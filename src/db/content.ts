import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { estimateDifficulty, lexicalProfile, type LexicalProfile } from "../lib/content/lexical";
import {
  itemMarks,
  PassageSchema,
  QuestionGroupSchema,
  type Passage,
  type QuestionGroup,
  type QuestionItem,
} from "../lib/content/schema";
import { countWords } from "../lib/content/text";
import { validatePassage } from "../lib/content/validate";
import type { GenerationRecord } from "../lib/generation/types";
import type { Db } from "./client";
import { passages, questionGroups, questions, type PassageStatus } from "./schema";

const ITEM_META_KEYS = new Set(["number", "skill", "evidence", "answer", "acceptedAnswers"]);

/**
 * Validates a passage and stores it, replacing any existing passage with the same slug.
 * The vocabulary profile and difficulty estimate are computed here for every passage.
 */
export async function upsertPassage(
  db: Db,
  input: Passage,
  opts: { status?: PassageStatus; generation?: GenerationRecord } = {},
): Promise<number> {
  const passage = PassageSchema.parse(input);
  const profile = lexicalProfile(passage.paragraphs.map((p) => p.text));
  const problems = validatePassage(passage);
  if (problems.length > 0) {
    throw new Error(`Passage "${passage.slug}" failed validation:\n- ${problems.join("\n- ")}`);
  }

  return db.transaction(async (tx) => {
    const existing = await tx.select({ id: passages.id }).from(passages).where(eq(passages.slug, passage.slug));
    if (existing.length > 0) {
      const id = existing[0].id;
      const groupIds = (
        await tx.select({ id: questionGroups.id }).from(questionGroups).where(eq(questionGroups.passageId, id))
      ).map((g) => g.id);
      if (groupIds.length > 0) await tx.delete(questions).where(inArray(questions.groupId, groupIds));
      await tx.delete(questionGroups).where(eq(questionGroups.passageId, id));
      await tx.delete(passages).where(eq(passages.id, id));
    }

    const [{ id: passageId }] = await tx
      .insert(passages)
      .values({
        slug: passage.slug,
        title: passage.title,
        track: passage.track,
        difficulty: passage.difficulty,
        topic: passage.topic,
        source: passage.source,
        paragraphs: passage.paragraphs,
        wordCount: countWords(passage.paragraphs.map((p) => p.text).join(" ")),
        status: opts.status ?? "approved",
        lexicalProfile: profile,
        estimatedDifficulty: estimateDifficulty(profile),
        generation: opts.generation ?? null,
      })
      .returning({ id: passages.id });

    for (const [position, group] of passage.questionGroups.entries()) {
      const { type, instructions, items, ...data } = group;
      const [{ id: groupId }] = await tx
        .insert(questionGroups)
        .values({ passageId, position, type, instructions, data })
        .returning({ id: questionGroups.id });

      await tx.insert(questions).values(
        items.map((item) => {
          const itemData = Object.fromEntries(Object.entries(item).filter(([k]) => !ITEM_META_KEYS.has(k)));
          const answer = "acceptedAnswers" in item ? { acceptedAnswers: item.acceptedAnswers } : { answer: item.answer };
          return {
            groupId,
            number: item.number,
            marks: itemMarks(item),
            skill: item.skill,
            data: itemData,
            answer,
            evidence: item.evidence,
          };
        }),
      );
    }

    return passageId;
  });
}

export type PassageSummary = {
  id: number;
  slug: string;
  title: string;
  track: "academic" | "general";
  difficulty: number;
  topic: string;
  wordCount: number;
  questionCount: number;
  questionTypes: QuestionGroup["type"][];
  status: PassageStatus;
  source: "original" | "ai_generated";
  estimatedDifficulty: number | null;
  lexicalProfile: LexicalProfile | null;
  generation: GenerationRecord | null;
};

/** Passages for learners (approved only) or, with a status filter, for the review screen. */
export async function listPassages(db: Db, opts: { status?: PassageStatus | "all" } = {}): Promise<PassageSummary[]> {
  const status = opts.status ?? "approved";
  const rows = await db.query.passages.findMany({
    where: status === "all" ? undefined : eq(passages.status, status),
    orderBy: [asc(passages.difficulty), asc(passages.title)],
    with: { questionGroups: { columns: { type: true }, with: { questions: { columns: { marks: true } } } } },
  });
  return rows.map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    track: p.track,
    difficulty: p.difficulty,
    topic: p.topic,
    wordCount: p.wordCount,
    questionCount: p.questionGroups.reduce((n, g) => n + g.questions.reduce((m, q) => m + q.marks, 0), 0),
    questionTypes: [...new Set(p.questionGroups.map((g) => g.type))],
    status: p.status,
    source: p.source,
    estimatedDifficulty: p.estimatedDifficulty,
    lexicalProfile: p.lexicalProfile,
    generation: p.generation,
  }));
}

export async function setPassageStatus(db: Db, slug: string, status: PassageStatus): Promise<void> {
  const [row] = await db.select({ generation: passages.generation }).from(passages).where(eq(passages.slug, slug));
  if (!row) throw new Error(`Unknown passage: ${slug}`);
  const generation = row.generation ? { ...row.generation, reviewedAt: new Date().toISOString() } : null;
  await db.update(passages).set({ status, generation }).where(eq(passages.slug, slug));
}

/**
 * Recomputes the vocabulary profile and estimate for every passage (after the word lists or formula change).
 * Generated passages waiting for review only because of the vocabulary check are re-decided;
 * anything with a blind-solver disagreement stays for a human.
 */
export async function reprofilePassages(
  db: Db,
  decide: (passage: Passage, generation: GenerationRecord, estimate: number) => { status: PassageStatus; flags: string[] },
): Promise<{ updated: number; released: string[] }> {
  const rows = await db.select({ slug: passages.slug, status: passages.status, generation: passages.generation }).from(passages);
  const released: string[] = [];
  for (const row of rows) {
    const passage = await getPassageBySlug(db, row.slug, { includeUnapproved: true });
    if (!passage) continue;
    const profile = lexicalProfile(passage.paragraphs.map((p) => p.text));
    const estimate = estimateDifficulty(profile);
    const set: Partial<typeof passages.$inferInsert> = { lexicalProfile: profile, estimatedDifficulty: estimate };
    if (row.generation && row.status === "needs_review" && row.generation.disagreements === 0) {
      const { status, flags } = decide(passage, row.generation, estimate);
      set.generation = { ...row.generation, flags };
      if (status === "approved") {
        set.status = "approved";
        released.push(row.slug);
      }
    }
    await db.update(passages).set(set).where(eq(passages.slug, row.slug));
  }
  return { updated: rows.length, released };
}

/** Slugs already stored (any status), so bank generation can resume. */
export async function existingSlugs(db: Db): Promise<Set<string>> {
  const rows = await db.select({ slug: passages.slug }).from(passages).orderBy(desc(passages.id));
  return new Set(rows.map((r) => r.slug));
}

/**
 * Loads a passage with all question groups, rebuilt into the validated content shape.
 * Learners only ever get approved passages; the review screen passes includeUnapproved.
 */
/**
 * Updates the wording and numbering of a stored passage's questions IN PLACE from an edited version, keeping
 * every row id, so attempts, answers, the error log and mastery stay attached (upsertPassage would delete them
 * through the cascade). Only allowed when the text, the groups and each item's answer + evidence are unchanged
 * (the one exception: an accepted-answers list that only gains entries):
 * items are matched on answer + evidence. Returns "missing" when the slug is not stored, "unchanged",
 * "updated", or a reason the edit is not in-place safe.
 */
export async function updateQuestionsInPlace(db: Db, input: Passage): Promise<"missing" | "unchanged" | "updated" | string> {
  const passage = PassageSchema.parse(input);
  const problems = validatePassage(passage);
  if (problems.length > 0) return `invalid: ${problems[0]}`;
  const row = await db.query.passages.findFirst({
    where: eq(passages.slug, passage.slug),
    with: { questionGroups: { orderBy: [asc(questionGroups.position)], with: { questions: true } } },
  });
  if (!row) return "missing";
  if (JSON.stringify(row.paragraphs) !== JSON.stringify(passage.paragraphs)) return "passage text differs";
  if (row.questionGroups.length !== passage.questionGroups.length) return "group count differs";

  const key = (answer: unknown, evidence: unknown) => JSON.stringify([answer, evidence]);
  const groupUpdates: { id: number; instructions: string; data: Record<string, unknown> }[] = [];
  const questionUpdates: {
    id: number;
    number: number;
    skill: QuestionItem["skill"];
    data: Record<string, unknown>;
    answer: Record<string, unknown> | null;
  }[] = [];

  for (const [position, group] of passage.questionGroups.entries()) {
    const stored = row.questionGroups[position];
    if (stored.type !== group.type || stored.questions.length !== group.items.length) return `group ${position + 1} differs`;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- `type` is dropped from the stored data on purpose
    const { type: _type, instructions, items, ...data } = group;
    if (stored.instructions !== instructions || JSON.stringify(stored.data) !== JSON.stringify(data))
      groupUpdates.push({ id: stored.id, instructions, data });
    const byKey = new Map(stored.questions.map((q) => [key(q.answer, q.evidence), q]));
    for (const item of items) {
      const answer = "acceptedAnswers" in item ? { acceptedAnswers: item.acceptedAnswers } : { answer: item.answer };
      let q = byKey.get(key(answer, item.evidence));
      let widened: Record<string, unknown> | null = null;
      if (q) byKey.delete(key(answer, item.evidence));
      else if ("acceptedAnswers" in item) {
        // Allowed: same evidence, and the new accepted list only adds to the stored one (no learner loses a mark).
        const lower = (v: unknown) => String(v).trim().toLowerCase();
        const next = new Set(item.acceptedAnswers.map(lower));
        const evidenceKey = JSON.stringify(item.evidence);
        for (const [k, cand] of byKey) {
          const old = (cand.answer as { acceptedAnswers?: unknown[] }).acceptedAnswers;
          if (JSON.stringify(cand.evidence) === evidenceKey && Array.isArray(old) && old.every((a) => next.has(lower(a)))) {
            q = cand;
            byKey.delete(k);
            widened = answer;
            break;
          }
        }
      }
      if (!q) return `Q${item.number}: answer or evidence changed`;
      const itemData = Object.fromEntries(Object.entries(item).filter(([k]) => !ITEM_META_KEYS.has(k)));
      if (widened || q.number !== item.number || q.skill !== item.skill || JSON.stringify(q.data) !== JSON.stringify(itemData))
        questionUpdates.push({ id: q.id, number: item.number, skill: item.skill, data: itemData, answer: widened });
    }
  }
  if (groupUpdates.length === 0 && questionUpdates.length === 0) return "unchanged";

  await db.transaction(async (tx) => {
    for (const g of groupUpdates)
      await tx.update(questionGroups).set({ instructions: g.instructions, data: g.data }).where(eq(questionGroups.id, g.id));
    for (const q of questionUpdates)
      await tx
        .update(questions)
        .set({ number: q.number, skill: q.skill, data: q.data, ...(q.answer ? { answer: q.answer } : {}) })
        .where(eq(questions.id, q.id));
  });
  return "updated";
}

export async function getPassageBySlug(
  db: Db,
  slug: string,
  opts: { includeUnapproved?: boolean } = {},
): Promise<(Passage & { id: number; wordCount: number; status: PassageStatus }) | null> {
  const row = await db.query.passages.findFirst({
    where: opts.includeUnapproved ? eq(passages.slug, slug) : and(eq(passages.slug, slug), eq(passages.status, "approved")),
    with: {
      questionGroups: {
        orderBy: [asc(questionGroups.position)],
        with: { questions: { orderBy: [asc(questions.number)] } },
      },
    },
  });
  if (!row) return null;

  const groups = row.questionGroups.map((g) =>
    QuestionGroupSchema.parse({
      type: g.type,
      instructions: g.instructions,
      ...g.data,
      items: g.questions.map((q) => ({ number: q.number, skill: q.skill, evidence: q.evidence, ...q.data, ...q.answer })),
    }),
  );

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    track: row.track,
    difficulty: row.difficulty,
    topic: row.topic,
    source: row.source,
    paragraphs: row.paragraphs,
    wordCount: row.wordCount,
    status: row.status,
    questionGroups: groups,
  };
}
