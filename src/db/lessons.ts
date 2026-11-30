import { and, asc, eq } from "drizzle-orm";
import type { Evidence, QuestionGroup, QuestionType } from "../lib/content/schema";
import { LESSON_ORDER } from "../lib/lessons/content";
import { advance, newProgress, type GroupRef, type LessonEvent, type LessonProgress } from "../lib/lessons/progress";
import { toPublicGroup, type PublicQuestionGroup } from "../lib/practice/public";
import type { Db } from "./client";
import { getPassageBySlug } from "./content";
import { lessonProgress, passages, questionGroups, skillScores, users } from "./schema";

/** Every question group in approved passages, for lessons and mixed practice. */
export async function groupRefs(db: Db, type?: QuestionType): Promise<GroupRef[]> {
  const rows = await db
    .select({
      slug: passages.slug,
      groupIndex: questionGroups.position,
      type: questionGroups.type,
      difficulty: passages.difficulty,
    })
    .from(questionGroups)
    .innerJoin(passages, eq(questionGroups.passageId, passages.id))
    .where(type ? and(eq(passages.status, "approved"), eq(questionGroups.type, type)) : eq(passages.status, "approved"))
    .orderBy(asc(passages.difficulty), asc(passages.slug), asc(questionGroups.position));
  return rows;
}

export type GroupMaterial = {
  ref: GroupRef;
  passage: { slug: string; title: string; topic: string; difficulty: number; wordCount: number; paragraphs: { label: string; text: string }[] };
  group: PublicQuestionGroup;
};

/** Passage text plus ONE question group, without answers (safe to send to the browser). */
export async function groupMaterial(db: Db, ref: GroupRef): Promise<GroupMaterial | null> {
  const full = await fullGroup(db, ref);
  if (!full) return null;
  return { ref, passage: full.passage, group: toPublicGroup(full.group) };
}

/** Passage plus one group WITH answers and evidence: only for worked examples, which show the solution. */
export async function fullGroup(db: Db, ref: GroupRef) {
  const p = await getPassageBySlug(db, ref.slug);
  const group = p?.questionGroups[ref.groupIndex];
  if (!p || !group) return null;
  return {
    passage: { slug: p.slug, title: p.title, topic: p.topic, difficulty: p.difficulty, wordCount: p.wordCount, paragraphs: p.paragraphs },
    group,
  };
}

export async function getLessonProgress(db: Db, userId: string): Promise<LessonProgress[]> {
  const rows = await db.select().from(lessonProgress).where(eq(lessonProgress.userId, userId));
  const byType = new Map(rows.map((r) => [r.questionType, r]));
  return LESSON_ORDER.map((type) => {
    const r = byType.get(type);
    return r ? { type, stage: r.stage, bestScore: r.bestScore, attempts: r.attempts } : newProgress(type);
  });
}

/** Applies a lesson event and stores the new progress. */
export async function applyLessonEvent(db: Db, userId: string, type: QuestionType, event: LessonEvent): Promise<LessonProgress> {
  await db.insert(users).values({ id: userId, displayName: "Learner" }).onConflictDoNothing();
  const [row] = await db
    .select()
    .from(lessonProgress)
    .where(and(eq(lessonProgress.userId, userId), eq(lessonProgress.questionType, type)));
  const current: LessonProgress = row ? { type, stage: row.stage, bestScore: row.bestScore, attempts: row.attempts } : newProgress(type);
  const next = advance(current, event);
  const now = new Date();
  const values = {
    stage: next.stage,
    bestScore: next.bestScore,
    attempts: next.attempts,
    updatedAt: now,
    passedAt: next.stage === "passed" ? (row?.passedAt ?? now) : null,
  };
  await db
    .insert(lessonProgress)
    .values({ userId, questionType: type, ...values })
    .onConflictDoUpdate({ target: [lessonProgress.userId, lessonProgress.questionType], set: values });
  return next;
}

/** Mastery per question type (0..1) from the skill scores. */
export async function typeMastery(db: Db, userId: string): Promise<Map<string, number>> {
  const rows = await db.select().from(skillScores).where(eq(skillScores.userId, userId));
  return new Map(rows.filter((r) => !r.skill.startsWith("skill:")).map((r) => [r.skill, r.mastery]));
}

export type Hint = { level: 1 | 2; message: string; paragraph?: string; quote?: string };

/**
 * Hints for guided practice. Level 1 points to the paragraph; level 2 shows the key sentence.
 * NOT GIVEN items have no evidence, so the hint teaches the check instead of giving the answer away.
 */
export async function lessonHint(db: Db, slug: string, number: number, level: 1 | 2): Promise<Hint> {
  const p = await getPassageBySlug(db, slug);
  const found = p?.questionGroups.flatMap((g) => g.items.map((item) => ({ g, item }))).find((x) => x.item.number === number);
  if (!found) throw new Error("Question not found");
  const evidence: Evidence[] = found.item.evidence;
  if (evidence.length === 0) {
    return {
      level,
      message:
        level === 1
          ? "Find the part of the text about this topic. Does any sentence confirm or contradict this exact claim?"
          : "Read the related sentences again: if none of them says this, or the opposite of this, the claim is simply not given.",
    };
  }
  const ev = evidence[0];
  return level === 1
    ? { level, paragraph: ev.paragraph, message: `Look in paragraph ${ev.paragraph}.` }
    : { level, paragraph: ev.paragraph, quote: ev.quote, message: `The key sentence is in paragraph ${ev.paragraph}.` };
}

export const isJudgementGroup = (g: QuestionGroup | PublicQuestionGroup) =>
  g.type === "true_false_not_given" || g.type === "yes_no_not_given";
