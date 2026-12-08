import { and, asc, eq, gt, inArray, max } from "drizzle-orm";
import type { QuestionType } from "../lib/content/schema";
import {
  advanceLevel,
  buildSkillMap,
  levelStatus,
  LEVELS,
  nextLevel,
  TOP_LEVEL,
  type LevelMark,
  type LevelStatus,
  type SkillMap,
} from "../lib/progress/levels";
import { bankBand, inBank } from "./bank";
import type { Db } from "./client";
import { answers, attempts, passages, questionGroups, questions, skillScores, users } from "./schema";

/**
 * The learner's scored answers since the current level started, with the band of each passage, oldest first.
 * Only shared-bank passages count: uploaded passages (feature 30) have no known band and never move the level path.
 */
export async function levelHistory(db: Db, userId: string, sinceAnswerId = 0): Promise<LevelMark[]> {
  const rows = await db
    .select({ band: bankBand, awarded: answers.marksAwarded, marks: questions.marks })
    .from(answers)
    .innerJoin(attempts, eq(answers.attemptId, attempts.id))
    .innerJoin(questions, eq(answers.questionId, questions.id))
    .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
    .innerJoin(passages, eq(questionGroups.passageId, passages.id))
    .where(and(eq(attempts.userId, userId), gt(answers.id, sinceAnswerId), inBank))
    .orderBy(asc(answers.id));
  return rows;
}

async function levelRow(db: Db, userId: string) {
  const [row] = await db.select({ level: users.level, since: users.levelStartAnswerId }).from(users).where(eq(users.id, userId));
  return { level: row?.level ?? null, since: row?.since ?? 0 };
}

export async function getLevel(db: Db, userId: string): Promise<number | null> {
  return (await levelRow(db, userId)).level;
}

/** Puts the learner on a level; only answers from now on count towards mastering it. */
export async function setLevel(db: Db, userId: string, level: number): Promise<void> {
  const [last] = await db.select({ id: max(answers.id) }).from(answers);
  const levelStartAnswerId = last?.id ?? 0;
  await db
    .insert(users)
    .values({ id: userId, displayName: "Learner", level, levelStartAnswerId })
    .onConflictDoUpdate({ target: users.id, set: { level, levelStartAnswerId } });
}

export type LevelChange = { from: number; to: number };

/** After new answers: moves the learner up one level when the current level is mastered (forward only). */
export async function refreshLevel(db: Db, userId: string): Promise<LevelChange | null> {
  const { level, since } = await levelRow(db, userId);
  if (level === null) return null;
  const to = advanceLevel(level, await levelHistory(db, userId, since));
  if (to === level) return null;
  await setLevel(db, userId, to);
  return { from: level, to };
}

export type PathView = {
  level: number | null;
  status: LevelStatus | null;
  next: number | null;
  levels: { band: number; state: "done" | "current" | "locked" }[];
  complete: boolean;
};

export async function getPath(db: Db, userId: string): Promise<PathView> {
  const { level, since } = await levelRow(db, userId);
  const all = [...LEVELS, TOP_LEVEL];
  if (level === null) return { level, status: null, next: null, levels: all.map((band) => ({ band, state: "locked" })), complete: false };
  const complete = level >= TOP_LEVEL;
  return {
    level,
    status: complete ? null : levelStatus(level, await levelHistory(db, userId, since)),
    next: complete ? null : nextLevel(level),
    levels: all.map((band) => ({ band, state: band < level ? "done" : band === level ? "current" : "locked" })),
    complete,
  };
}

export async function getSkillMap(db: Db, userId: string): Promise<SkillMap> {
  return buildSkillMap(await db.select().from(skillScores).where(eq(skillScores.userId, userId)));
}

export type Recommendation = {
  slug: string;
  title: string;
  topic: string;
  difficulty: number;
  wordCount: number;
  questionTypes: QuestionType[];
  /** Why it was picked, shown to the learner. */
  reason: string;
};

/**
 * Passages that fit the learner now: at their path level, not yet practised, those with the
 * weakest question type first. Falls back to the nearest bands when the level runs out.
 */
export async function recommendPassages(
  db: Db,
  userId: string,
  opts: { level: number; focusType?: QuestionType | null; limit?: number },
): Promise<Recommendation[]> {
  const limit = opts.limit ?? 3;
  const band = Math.min(opts.level, LEVELS[LEVELS.length - 1]);
  const rows = await db.query.passages.findMany({
    where: inBank,
    columns: { id: true, slug: true, title: true, topic: true, difficulty: true, wordCount: true, track: true },
    with: { questionGroups: { columns: { type: true } } },
  });
  const practised = new Set(
    (
      await db
        .select({ passageId: attempts.passageId })
        .from(attempts)
        .where(and(eq(attempts.userId, userId), inArray(attempts.mode, ["practice", "mock"])))
    ).map((r) => r.passageId),
  );

  const candidates = rows
    .flatMap((p) => (p.track === "academic" && p.difficulty !== null && !practised.has(p.id) ? [{ ...p, difficulty: p.difficulty }] : []))
    .map((p) => {
      const types = [...new Set(p.questionGroups.map((g) => g.type))];
      const hasFocus = !!opts.focusType && types.includes(opts.focusType);
      return { p, types, hasFocus, distance: Math.abs(p.difficulty - band) };
    })
    .sort(
      (a, b) =>
        a.distance - b.distance ||
        Number(b.hasFocus) - Number(a.hasFocus) ||
        // Stay at or below the level before going above it.
        a.p.difficulty - b.p.difficulty ||
        a.p.slug.localeCompare(b.p.slug),
    );

  return candidates.slice(0, limit).map(({ p, types, hasFocus }) => ({
    slug: p.slug,
    title: p.title,
    topic: p.topic,
    difficulty: p.difficulty,
    wordCount: p.wordCount,
    questionTypes: types,
    reason:
      p.difficulty === band
        ? hasFocus
          ? "Your level · trains your weakest question type"
          : "Your level"
        : p.difficulty < band
          ? "Just below your level"
          : "Just above your level",
  }));
}
