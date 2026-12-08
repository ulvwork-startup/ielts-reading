import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { estimatedBand, MOCK_DURATION_MS, offsetGroup, selectMockPassages, splitResponses, SUBMIT_GRACE_MS, type MockCandidate } from "../lib/mock/mock";
import { itemPrompt } from "../lib/practice/display";
import { TYPE_TIPS } from "../lib/practice/errors";
import { gradePassage } from "../lib/practice/grading";
import { toPublicPassage, type PublicPassage } from "../lib/practice/public";
import type { Confidence, ItemResponse } from "../lib/practice/types";
import { bankBand, inBank } from "./bank";
import type { Db } from "./client";
import { getPassageBySlug } from "./content";
import type { GradedItem } from "./practice";
import { recordAttempt } from "./practice";
import { getLevel } from "./progress";
import { answers, attempts, errorLogs, mockTests, passages, questionGroups, questions, users, type MockPassageRef, type MockTiming } from "./schema";

/**
 * Full mock test (feature 17). The server owns the clock: the deadline is stored when the test
 * starts, answers are saved as the learner works, and a test past its deadline is submitted with
 * whatever was saved, so a reload or a lost connection never costs time or answers.
 */

export type MockRow = typeof mockTests.$inferSelect;

async function candidates(db: Db, userId: string): Promise<MockCandidate[]> {
  const rows = await db
    .select({
      id: passages.id,
      slug: passages.slug,
      band: bankBand,
      topic: passages.topic,
      words: passages.wordCount,
      marks: sql<number>`sum(${questions.marks})`,
      argumentative: sql<number>`max(${questionGroups.type} = 'yes_no_not_given')`,
    })
    .from(passages)
    .innerJoin(questionGroups, eq(questionGroups.passageId, passages.id))
    .innerJoin(questions, eq(questions.groupId, questionGroups.id))
    .where(and(inBank, eq(passages.track, "academic")))
    .groupBy(passages.id);
  const done = new Set(
    (
      await db
        .select({ id: attempts.passageId })
        .from(attempts)
        .where(and(eq(attempts.userId, userId), inArray(attempts.mode, ["practice", "mock"])))
    ).map((r) => r.id),
  );
  return rows.map((r) => ({
    slug: r.slug,
    band: r.band,
    topic: r.topic,
    marks: Number(r.marks),
    words: r.words,
    argumentative: Number(r.argumentative) === 1,
    practised: done.has(r.id),
  }));
}

export async function startMock(db: Db, userId: string, opts: { seed?: number; now?: Date } = {}): Promise<MockRow> {
  const now = opts.now ?? new Date();
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  await db.insert(users).values({ id: userId, displayName: "Learner" }).onConflictDoNothing();
  await db
    .update(mockTests)
    .set({ status: "abandoned" })
    .where(and(eq(mockTests.userId, userId), eq(mockTests.status, "in_progress")));
  const picked = selectMockPassages(await candidates(db, userId), await getLevel(db, userId), seed);
  if (!picked) throw new Error("The bank has no set of 3 passages with exactly 40 questions");
  let offset = 0;
  const refs: MockPassageRef[] = picked.map((p) => {
    const ref = { slug: p.slug, offset, marks: p.marks };
    offset += p.marks;
    return ref;
  });
  const [row] = await db
    .insert(mockTests)
    .values({ userId, passages: refs, startedAt: now, deadlineAt: new Date(now.getTime() + MOCK_DURATION_MS), responses: {}, timing: { perQuestionMs: {}, perPassageMs: {} } })
    .returning();
  return row;
}

async function ownMock(db: Db, userId: string, id: number): Promise<MockRow> {
  const [row] = await db.select().from(mockTests).where(and(eq(mockTests.id, id), eq(mockTests.userId, userId)));
  if (!row) throw new Error("Mock test not found");
  return row;
}

/** The test in progress, if any. One past its deadline is submitted first (with its saved answers). */
export async function activeMock(db: Db, userId: string, now = new Date()): Promise<MockRow | null> {
  const [row] = await db
    .select()
    .from(mockTests)
    .where(and(eq(mockTests.userId, userId), eq(mockTests.status, "in_progress")))
    .orderBy(desc(mockTests.id))
    .limit(1);
  if (!row) return null;
  if (now.getTime() > row.deadlineAt.getTime() + SUBMIT_GRACE_MS) {
    await submitMock(db, userId, { id: row.id, auto: true }, now);
    return null;
  }
  return row;
}

export async function getMock(db: Db, userId: string, id: number, now = new Date()): Promise<MockRow> {
  const row = await ownMock(db, userId, id);
  if (row.status === "in_progress" && now.getTime() > row.deadlineAt.getTime() + SUBMIT_GRACE_MS) {
    await submitMock(db, userId, { id, auto: true }, now);
    return ownMock(db, userId, id);
  }
  return row;
}

export type MockPassage = PublicPassage & { offset: number; marks: number; band: number };

/** The three passages renumbered 1–40, without answers (safe for the browser before submitting). */
export async function mockMaterial(db: Db, row: MockRow): Promise<MockPassage[]> {
  const out: MockPassage[] = [];
  for (const ref of row.passages) {
    const p = await getPassageBySlug(db, ref.slug, { includeUnapproved: true });
    if (!p) throw new Error(`Passage missing: ${ref.slug}`);
    const pub = toPublicPassage(p);
    out.push({ ...pub, questionGroups: pub.questionGroups.map((g) => offsetGroup(g, ref.offset)), offset: ref.offset, marks: ref.marks, band: p.difficulty });
  }
  return out;
}

type Answers = Record<string, ItemResponse>;
const clean = (r: Answers): Answers =>
  Object.fromEntries(Object.entries(r).filter(([k, v]) => Number(k) >= 1 && Number(k) <= 40 && (typeof v === "string" ? v.length <= 200 : v.length <= 5)));

/** Autosave while the test runs; refused once the time (plus a short grace) is over. */
export async function saveMock(db: Db, userId: string, input: { id: number; responses: Answers; timing?: MockTiming }, now = new Date()) {
  const row = await ownMock(db, userId, input.id);
  if (row.status !== "in_progress") throw new Error("This test is already submitted");
  if (now.getTime() > row.deadlineAt.getTime() + SUBMIT_GRACE_MS) throw new Error("Time is up");
  await db
    .update(mockTests)
    .set({ responses: clean(input.responses), ...(input.timing ? { timing: input.timing } : {}) })
    .where(eq(mockTests.id, row.id));
  return { savedAt: now.getTime() };
}

/**
 * Grades the test: each passage is stored as an attempt (mode "mock"), so answers feed mastery,
 * the error log and the level path. Answers sent after the deadline (+ grace) are ignored.
 */
export async function submitMock(
  db: Db,
  userId: string,
  input: { id: number; responses?: Answers; timing?: MockTiming; auto?: boolean },
  now = new Date(),
): Promise<MockRow> {
  const row = await ownMock(db, userId, input.id);
  if (row.status === "submitted") return row;
  if (row.status !== "in_progress") throw new Error("This test was abandoned");
  const inTime = now.getTime() <= row.deadlineAt.getTime() + SUBMIT_GRACE_MS;
  const final = inTime && input.responses ? clean(input.responses) : row.responses;
  const timing = (inTime && input.timing) || row.timing || { perQuestionMs: {}, perPassageMs: {} };

  const parts = splitResponses(final as Record<number, ItemResponse>, row.passages);
  const attemptIds: number[] = [];
  let score = 0;
  let maxScore = 0;
  for (const [i, part] of parts.entries()) {
    const ref = row.passages[i];
    const timeMs: Record<number, number> = {};
    for (const [k, v] of Object.entries(timing.perQuestionMs)) {
      const n = Number(k) - ref.offset;
      if (n >= 1 && n <= ref.marks) timeMs[n] = v;
    }
    const res = await recordAttempt(
      db,
      userId,
      { slug: part.slug, responses: part.responses, confidence: {}, timeMs, startedAt: row.startedAt.getTime() },
      { mode: "mock" },
    );
    attemptIds.push(res.attemptId);
    score += res.score;
    maxScore += res.maxScore;
  }
  const [saved] = await db
    .update(mockTests)
    .set({
      status: "submitted",
      responses: final,
      timing,
      submittedAt: inTime ? now : row.deadlineAt,
      autoSubmitted: !!input.auto,
      attemptIds,
      score,
      maxScore,
      band: estimatedBand(score),
    })
    .where(eq(mockTests.id, row.id))
    .returning();
  return saved;
}

export type MockReviewPassage = MockPassage & { items: GradedItem[]; score: number; maxScore: number; timeMs: number };

/** After submitting: each passage with graded items (answers and evidence), numbered 1–40. */
export async function mockReview(db: Db, userId: string, id: number): Promise<{ row: MockRow; passages: MockReviewPassage[] }> {
  const row = await getMock(db, userId, id);
  if (row.status !== "submitted") throw new Error("Not submitted yet");
  const material = await mockMaterial(db, row);
  const out: MockReviewPassage[] = [];
  for (const [i, ref] of row.passages.entries()) {
    const p = (await getPassageBySlug(db, ref.slug, { includeUnapproved: true }))!;
    const attemptId = row.attemptIds?.[i];
    const stored = attemptId
      ? await db
          .select({ id: answers.id, number: questions.number, confidence: answers.confidence, errorType: errorLogs.errorType })
          .from(answers)
          .innerJoin(questions, eq(answers.questionId, questions.id))
          .leftJoin(errorLogs, eq(errorLogs.answerId, answers.id))
          .where(eq(answers.attemptId, attemptId))
      : [];
    const byNumber = new Map(stored.map((s) => [s.number, s]));
    const local = splitResponses(row.responses as Record<number, ItemResponse>, [ref])[0].responses;
    const graded = gradePassage(p, local).results;
    const items: GradedItem[] = graded.map((r) => {
      const s = byNumber.get(r.number);
      return {
        number: r.number + ref.offset,
        lastNumber: r.lastNumber + ref.offset,
        type: r.type,
        correct: r.correct,
        marksAwarded: r.marksAwarded,
        maxMarks: r.maxMarks,
        response: r.response,
        correctAnswer: r.correctAnswer,
        evidence: r.evidence,
        answerId: s?.id ?? 0,
        prompt: itemPrompt(r.group, r.item),
        confidence: (s?.confidence ?? null) as Confidence | null,
        errorType: r.correct ? null : (s?.errorType ?? null),
        tip: r.correct ? null : TYPE_TIPS[r.type],
      };
    });
    out.push({
      ...material[i],
      items,
      score: items.reduce((n, x) => n + x.marksAwarded, 0),
      maxScore: items.reduce((n, x) => n + x.maxMarks, 0),
      timeMs: row.timing?.perPassageMs[ref.slug] ?? 0,
    });
  }
  return { row, passages: out };
}

export async function listMocks(db: Db, userId: string) {
  return db
    .select({ id: mockTests.id, status: mockTests.status, score: mockTests.score, band: mockTests.band, startedAt: mockTests.startedAt, autoSubmitted: mockTests.autoSubmitted })
    .from(mockTests)
    .where(and(eq(mockTests.userId, userId), eq(mockTests.status, "submitted")))
    .orderBy(desc(mockTests.id))
    .limit(10);
}

