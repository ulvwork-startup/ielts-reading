import { and, count, desc, eq, inArray, isNotNull, lte } from "drizzle-orm";
import type { Evidence, QuestionType } from "../lib/content/schema";
import { describeResponseFor, itemPrompt } from "../lib/practice/display";
import { classifyError, TYPE_TIPS, type ErrorType } from "../lib/practice/errors";
import { describeCorrectAnswer, gradePassage } from "../lib/practice/grading";
import { skillKeys, updateMastery } from "../lib/practice/mastery";
import type { Confidence, ItemResult, Responses } from "../lib/practice/types";
import type { Db } from "./client";
import { refreshLevel, type LevelChange } from "./progress";
import { answers, attempts, errorLogs, passages, questionGroups, questions, skillScores, users } from "./schema";
import { getReadablePassage, type ReadablePassage } from "./uploads";

export const LOCAL_USER_ID = "local";
const DAY_MS = 24 * 60 * 60 * 1000;

export type Submission = {
  slug: string;
  responses: Responses;
  confidence: Record<number, Confidence>;
  timeMs: Record<number, number>;
  /** Client clock when the learner opened the passage (ms since epoch). */
  startedAt: number;
};

export type GradedItem = ItemResult & {
  answerId: number;
  prompt: string;
  confidence: Confidence | null;
  /** Set for wrong answers only. */
  errorType: ErrorType | null;
  tip: string | null;
};

export type AttemptResult = {
  attemptId: number;
  score: number;
  maxScore: number;
  durationMs: number;
  items: GradedItem[];
  /** Set when these answers completed the current level and unlocked the next one. */
  levelChange?: LevelChange | null;
};

async function ensureUser(db: Db, userId: string) {
  await db.insert(users).values({ id: userId, displayName: "Learner" }).onConflictDoNothing();
}

/**
 * Grades a submission on the server, stores the attempt, answers, error log and skill mastery,
 * and returns feedback (now safe to reveal answers and evidence).
 */
export type RecordOptions = {
  mode?: "practice" | "lesson" | "placement" | "mock" | "class";
  /** Grade only these items (first question numbers), e.g. one question group in a lesson. */
  numbers?: number[];
  /** Add the answers to an existing attempt of this user on this passage (item-by-item checking). */
  attemptId?: number;
  /** Learner's reasoning per item (e.g. why NOT GIVEN), stored as the answer's self-explanation. */
  justifications?: Record<number, string>;
};

export async function recordAttempt(db: Db, userId: string, sub: Submission, opts: RecordOptions = {}): Promise<AttemptResult> {
  // The single access rule: bank passages, or an uploaded passage of this user / their class (feature 30).
  const passage = await getReadablePassage(db, sub.slug, userId);
  if (!passage) throw new Error(`Unknown passage: ${sub.slug}`);
  // Uploaded passages have unknown difficulty and unverified questions: they never feed the skill map or the level path.
  const uploaded = passage.status === "private";

  const idRows = await db
    .select({ id: questions.id, number: questions.number })
    .from(questions)
    .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
    .where(eq(questionGroups.passageId, passage.id));
  const questionIdByNumber = new Map(idRows.map((r) => [r.number, r.id]));

  const all = gradePassage(passage, sub.responses);
  const selected = opts.numbers ? all.results.filter((r) => opts.numbers!.includes(r.number)) : all.results;
  if (opts.numbers && selected.length !== new Set(opts.numbers).size) throw new Error("Unknown question number");
  const graded = {
    results: selected,
    score: selected.reduce((n, r) => n + r.marksAwarded, 0),
    maxScore: selected.reduce((n, r) => n + r.maxMarks, 0),
  };
  const now = new Date();
  // Never trust the client clock blindly: clamp to the last 6 hours.
  const startedAt = new Date(Math.min(now.getTime(), Math.max(sub.startedAt, now.getTime() - 6 * 60 * 60 * 1000)));

  await ensureUser(db, userId);

  const result = await db.transaction(async (tx) => {
    let attemptId: number;
    if (opts.attemptId !== undefined) {
      const [own] = await tx
        .select({ id: attempts.id })
        .from(attempts)
        .where(and(eq(attempts.id, opts.attemptId), eq(attempts.userId, userId), eq(attempts.passageId, passage.id)));
      if (!own) throw new Error("Attempt not found");
      attemptId = own.id;
    } else {
      [{ id: attemptId }] = await tx
        .insert(attempts)
        .values({
          userId,
          passageId: passage.id,
          mode: opts.mode ?? "practice",
          startedAt,
          finishedAt: now,
          score: graded.score,
          maxScore: graded.maxScore,
        })
        .returning({ id: attempts.id });
    }

    const items: GradedItem[] = [];
    for (const r of graded.results) {
      const questionId = questionIdByNumber.get(r.number);
      if (questionId === undefined) throw new Error(`Question ${r.number} missing in database`);
      const confidence = sub.confidence[r.number] ?? null;
      const timeMs = sub.timeMs[r.number];

      const [{ id: answerId }] = await tx
        .insert(answers)
        .values({
          attemptId,
          questionId,
          response: r.response ?? "",
          isCorrect: r.correct,
          marksAwarded: r.marksAwarded,
          confidence,
          timeMs: Number.isFinite(timeMs) ? Math.round(timeMs) : null,
          selfExplanation: opts.justifications?.[r.number]?.trim().slice(0, 2000) || null,
        })
        .returning({ id: answers.id });

      let errorType: ErrorType | null = null;
      if (r.correct) {
        // Answered right now: earlier mistakes on this question stop coming back (feature 13).
        await tx
          .update(errorLogs)
          .set({ nextReviewAt: null })
          .where(and(eq(errorLogs.userId, userId), eq(errorLogs.questionId, questionId), isNotNull(errorLogs.nextReviewAt)));
      } else {
        errorType = classifyError(r.group, r.item, r.response);
        await tx.insert(errorLogs).values({
          userId,
          answerId,
          questionId,
          errorType,
          nextReviewAt: new Date(now.getTime() + DAY_MS),
        });
      }

      items.push({
        number: r.number,
        lastNumber: r.lastNumber,
        type: r.type,
        correct: r.correct,
        marksAwarded: r.marksAwarded,
        maxMarks: r.maxMarks,
        response: r.response,
        correctAnswer: r.correctAnswer,
        evidence: r.evidence,
        answerId,
        prompt: itemPrompt(r.group, r.item),
        confidence,
        errorType,
        tip: r.correct ? null : TYPE_TIPS[r.type],
      });
    }

    // Skill mastery: each item is one observation for its question type and its sub-skill (bank passages only).
    const observations = (uploaded ? [] : graded.results).flatMap((r) =>
      skillKeys(r.type, r.item.skill).map((key) => ({ key, score: r.marksAwarded / r.maxMarks })),
    );
    const keys = [...new Set(observations.map((o) => o.key))];
    const existing = keys.length
      ? await tx
          .select()
          .from(skillScores)
          .where(and(eq(skillScores.userId, userId), inArray(skillScores.skill, keys)))
      : [];
    const state = new Map(existing.map((s) => [s.skill, { mastery: s.mastery, count: s.attemptsCount }]));
    for (const o of observations) {
      const s = state.get(o.key) ?? { mastery: 0, count: 0 };
      state.set(o.key, { mastery: updateMastery(s.mastery, s.count, o.score), count: s.count + 1 });
    }
    for (const [skill, s] of state) {
      await tx
        .insert(skillScores)
        .values({ userId, skill, mastery: s.mastery, attemptsCount: s.count, updatedAt: now })
        .onConflictDoUpdate({
          target: [skillScores.userId, skillScores.skill],
          set: { mastery: s.mastery, attemptsCount: s.count, updatedAt: now },
        });
    }

    if (opts.attemptId !== undefined) {
      // Item-by-item attempt: keep the attempt's totals in step with all of its answers.
      const totals = await tx
        .select({ awarded: answers.marksAwarded, marks: questions.marks })
        .from(answers)
        .innerJoin(questions, eq(answers.questionId, questions.id))
        .where(eq(answers.attemptId, attemptId));
      await tx
        .update(attempts)
        .set({
          score: totals.reduce((n, t) => n + t.awarded, 0),
          maxScore: totals.reduce((n, t) => n + t.marks, 0),
          finishedAt: now,
        })
        .where(eq(attempts.id, attemptId));
    }

    return {
      attemptId,
      score: graded.score,
      maxScore: graded.maxScore,
      durationMs: now.getTime() - startedAt.getTime(),
      items,
    };
  });
  // Mastery-based level path (feature 3): new answers may unlock the next level.
  const levelChange = await refreshLevel(db, userId);
  return { ...result, levelChange };
}

/** Saves the learner's own explanation and chosen reason for a wrong answer (features 13, 14). */
export async function saveReflection(
  db: Db,
  userId: string,
  input: { answerId: number; errorType: ErrorType; explanation: string },
): Promise<void> {
  const owned = await db
    .select({ id: answers.id })
    .from(answers)
    .innerJoin(attempts, eq(answers.attemptId, attempts.id))
    .where(and(eq(answers.id, input.answerId), eq(attempts.userId, userId)));
  if (owned.length === 0) throw new Error("Answer not found");

  const explanation = input.explanation.trim().slice(0, 2000);
  await db.transaction(async (tx) => {
    await tx
      .update(answers)
      .set({ selfExplanation: explanation || null })
      .where(eq(answers.id, input.answerId));
    await tx
      .update(errorLogs)
      .set({ errorType: input.errorType, note: explanation || null })
      .where(and(eq(errorLogs.answerId, input.answerId), eq(errorLogs.userId, userId)));
  });
}

export type MistakeEntry = {
  id: number;
  passageTitle: string;
  passageSlug: string;
  number: number;
  type: QuestionType;
  prompt: string;
  response: string;
  correctAnswer: string;
  evidence: Evidence[];
  errorType: ErrorType;
  note: string | null;
  createdAt: Date;
  nextReviewAt: Date | null;
};

/** The learner's error log, newest first. */
export async function listMistakes(db: Db, userId: string, limit = 100): Promise<MistakeEntry[]> {
  const rows = await db
    .select({
      id: errorLogs.id,
      errorType: errorLogs.errorType,
      note: errorLogs.note,
      createdAt: errorLogs.createdAt,
      nextReviewAt: errorLogs.nextReviewAt,
      number: questions.number,
      response: answers.response,
      slug: passages.slug,
    })
    .from(errorLogs)
    .innerJoin(answers, eq(errorLogs.answerId, answers.id))
    .innerJoin(questions, eq(errorLogs.questionId, questions.id))
    .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
    .innerJoin(passages, eq(questionGroups.passageId, passages.id))
    .where(eq(errorLogs.userId, userId))
    .orderBy(desc(errorLogs.createdAt), desc(errorLogs.id))
    .limit(limit);

  const passageCache = new Map<string, ReadablePassage | null>();
  const entries: MistakeEntry[] = [];
  for (const row of rows) {
    if (!passageCache.has(row.slug)) passageCache.set(row.slug, await getReadablePassage(db, row.slug, userId));
    const passage = passageCache.get(row.slug);
    if (!passage) continue;
    for (const group of passage.questionGroups) {
      const item = group.items.find((i) => i.number === row.number);
      if (!item) continue;
      entries.push({
        id: row.id,
        passageTitle: passage.title,
        passageSlug: passage.slug,
        number: row.number,
        type: group.type,
        prompt: itemPrompt(group, item),
        response: describeResponseFor(group, row.response as string | string[]),
        correctAnswer: describeCorrectAnswer(group, item),
        evidence: item.evidence,
        errorType: row.errorType,
        note: row.note,
        createdAt: row.createdAt,
        nextReviewAt: row.nextReviewAt,
      });
    }
  }
  return entries;
}

/** Mastery per skill for the learner (used by the results summary; full skill map is Phase 5). */
export async function getSkillScores(db: Db, userId: string) {
  return db.select().from(skillScores).where(eq(skillScores.userId, userId));
}

/** Error-log entries whose retry is due now (the "Ready to retry" list on /mistakes), and the whole log size. */
export async function mistakeCounts(db: Db, userId: string, now = new Date()): Promise<{ due: number; total: number }> {
  const [[due], [total]] = await Promise.all([
    db
      .select({ n: count() })
      .from(errorLogs)
      .innerJoin(questions, eq(errorLogs.questionId, questions.id))
      .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
      .innerJoin(passages, eq(questionGroups.passageId, passages.id))
      .where(and(eq(errorLogs.userId, userId), isNotNull(errorLogs.nextReviewAt), lte(errorLogs.nextReviewAt, now), inArray(passages.status, ["approved", "private"]))),
    db.select({ n: count() }).from(errorLogs).where(eq(errorLogs.userId, userId)),
  ]);
  return { due: due?.n ?? 0, total: total?.n ?? 0 };
}
