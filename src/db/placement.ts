import { and, desc, eq } from "drizzle-orm";
import type { QuestionType, Skill } from "../lib/content/schema";
import { mulberry32 } from "../lib/lessons/progress";
import { placementOutcome, selectNextGroup, shouldStop, type CandidateGroup, type PlacementOutcome } from "../lib/placement/cat";
import { ABILITY_PRIOR, calibrate, estimateAbility, priorDifficulty, type Observation, type Response } from "../lib/placement/irt";
import { startingLevel } from "../lib/progress/levels";
import type { Confidence, Responses } from "../lib/practice/types";
import { bankBand, inBank } from "./bank";
import type { Db } from "./client";
import { groupMaterial, type GroupMaterial } from "./lessons";
import { recordAttempt } from "./practice";
import { setLevel } from "./progress";
import { answers, attempts, passages, placementTests, questionGroups, questions, users, type PlacementStep } from "./schema";

/** One bank item with its difficulty: calibrated if real answers exist, otherwise the prior estimate. */
export type BankItem = {
  questionId: number;
  slug: string;
  groupIndex: number;
  type: QuestionType;
  band: number;
  number: number;
  skill: Skill;
  marks: number;
  b: number;
  prior: number;
  calibrated: boolean;
};

/** Every academic item in the approved bank with its IRT difficulty. */
export async function bankItems(db: Db): Promise<BankItem[]> {
  const rows = await db
    .select({
      questionId: questions.id,
      slug: passages.slug,
      groupIndex: questionGroups.position,
      type: questionGroups.type,
      band: bankBand,
      number: questions.number,
      skill: questions.skill,
      marks: questions.marks,
      difficulty: questions.difficulty,
    })
    .from(questions)
    .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
    .innerJoin(passages, eq(questionGroups.passageId, passages.id))
    .where(and(inBank, eq(passages.track, "academic")));
  return rows.map(({ difficulty, ...r }) => {
    const prior = priorDifficulty(r.band, r.type, r.skill);
    return { ...r, prior, b: difficulty ?? prior, calibrated: difficulty !== null };
  });
}

const groupKey = (slug: string, groupIndex: number) => `${slug}#${groupIndex}`;

function candidateGroups(items: BankItem[]): CandidateGroup[] {
  const groups = new Map<string, CandidateGroup>();
  for (const i of items) {
    const key = groupKey(i.slug, i.groupIndex);
    let g = groups.get(key);
    if (!g) {
      g = { slug: i.slug, groupIndex: i.groupIndex, type: i.type, difficulty: i.band, items: [] };
      groups.set(key, g);
    }
    g.items.push({ b: i.b, marks: i.marks });
  }
  return [...groups.values()];
}

export type PlacementTest = typeof placementTests.$inferSelect;

export async function activePlacement(db: Db, userId: string): Promise<PlacementTest | null> {
  const [row] = await db
    .select()
    .from(placementTests)
    .where(and(eq(placementTests.userId, userId), eq(placementTests.status, "in_progress")))
    .orderBy(desc(placementTests.id))
    .limit(1);
  return row ?? null;
}

export async function latestPlacement(db: Db, userId: string): Promise<PlacementTest | null> {
  const [row] = await db
    .select()
    .from(placementTests)
    .where(and(eq(placementTests.userId, userId), eq(placementTests.status, "completed")))
    .orderBy(desc(placementTests.id))
    .limit(1);
  return row ?? null;
}

/** All answers so far in this test as IRT observations. */
const observations = (steps: PlacementStep[]): Observation[] => steps.flatMap((s) => s.observations);

function pickNext(items: BankItem[], test: Pick<PlacementTest, "seed">, steps: PlacementStep[], theta: number) {
  // A new random stream per step, so resuming the test gives the same choice.
  const random = mulberry32(test.seed + steps.length * 7919);
  return selectNextGroup(candidateGroups(items), theta, steps, random);
}

/** Starts a new test (any unfinished one is abandoned) and chooses its first group. */
export async function startPlacement(db: Db, userId: string, seed = Math.floor(Math.random() * 2 ** 31)): Promise<PlacementTest> {
  await db.insert(users).values({ id: userId, displayName: "Learner" }).onConflictDoNothing();
  await db
    .update(placementTests)
    .set({ status: "abandoned", current: null })
    .where(and(eq(placementTests.userId, userId), eq(placementTests.status, "in_progress")));

  const first = pickNext(await bankItems(db), { seed }, [], ABILITY_PRIOR.mean);
  if (!first) throw new Error("The question bank is empty: run npm run db:setup");
  const now = new Date();
  const [row] = await db
    .insert(placementTests)
    .values({
      userId,
      seed,
      startedAt: now,
      steps: [],
      current: { slug: first.slug, groupIndex: first.groupIndex, servedAt: now.getTime() },
    })
    .returning();
  return row;
}

/** The group the learner is answering now, without answers (safe for the browser). */
export async function currentPlacementMaterial(db: Db, test: PlacementTest): Promise<GroupMaterial | null> {
  if (!test.current) return null;
  const items = await bankItems(db);
  const type = items.find((i) => i.slug === test.current!.slug && i.groupIndex === test.current!.groupIndex)?.type;
  if (!type) return null;
  return groupMaterial(db, { slug: test.current.slug, groupIndex: test.current.groupIndex, type, difficulty: 0 });
}

export type PlacementResult = PlacementOutcome & {
  testId: number;
  theta: number;
  se: number;
  level: number;
  steps: PlacementStep[];
  durationMs: number;
  score: number;
  maxScore: number;
};

export function resultOf(test: PlacementTest): PlacementResult | null {
  if (test.status !== "completed" || test.band === null || test.theta === null || test.se === null) return null;
  return {
    testId: test.id,
    band: test.band,
    cefr: (test.cefr ?? "B1") as PlacementOutcome["cefr"],
    low: test.bandLow ?? test.band,
    high: test.bandHigh ?? test.band,
    theta: test.theta,
    se: test.se,
    level: startingLevel(test.band),
    steps: test.steps,
    durationMs: (test.finishedAt?.getTime() ?? Date.now()) - test.startedAt.getTime(),
    score: test.steps.reduce((n, s) => n + s.score, 0),
    maxScore: test.steps.reduce((n, s) => n + s.maxScore, 0),
  };
}

export type StepSubmission = {
  testId: number;
  slug: string;
  groupIndex: number;
  responses: Responses;
  confidence: Record<number, Confidence>;
  timeMs: Record<number, number>;
};

export type StepOutcome =
  | { done: false; step: number; material: GroupMaterial }
  | { done: true; result: PlacementResult };

/**
 * Grades the current group (stored like any attempt, mode "placement"), updates the ability
 * estimate, then either serves the next most informative group or finishes the test,
 * saves the band and places the learner on the level path.
 */
export async function submitPlacementStep(db: Db, userId: string, sub: StepSubmission): Promise<StepOutcome> {
  const test = await activePlacement(db, userId);
  if (!test || test.id !== sub.testId || !test.current) throw new Error("No placement test in progress");
  if (test.current.slug !== sub.slug || test.current.groupIndex !== sub.groupIndex) throw new Error("This is not the current question set");

  const items = await bankItems(db);
  const groupItems = items.filter((i) => i.slug === sub.slug && i.groupIndex === sub.groupIndex);
  if (groupItems.length === 0) throw new Error("Question set not found");

  const res = await recordAttempt(
    db,
    userId,
    { slug: sub.slug, responses: sub.responses, confidence: sub.confidence, timeMs: sub.timeMs, startedAt: test.current.servedAt },
    { mode: "placement", numbers: groupItems.map((i) => i.number) },
  );

  const byNumber = new Map(groupItems.map((i) => [i.number, i]));
  const stepObs: Observation[] = res.items.map((r) => ({ b: byNumber.get(r.number)!.b, marks: r.maxMarks, awarded: r.marksAwarded }));
  const prevSteps = test.steps;
  const estimate = estimateAbility([...observations(prevSteps), ...stepObs]);
  const steps: PlacementStep[] = [
    ...prevSteps,
    {
      slug: sub.slug,
      groupIndex: sub.groupIndex,
      type: groupItems[0].type,
      band: groupItems[0].band,
      attemptId: res.attemptId,
      score: res.score,
      maxScore: res.maxScore,
      theta: estimate.theta,
      se: estimate.se,
      observations: stepObs,
    },
  ];

  const now = new Date();
  const elapsed = now.getTime() - test.startedAt.getTime();
  const next = shouldStop(steps.length, estimate, elapsed) ? null : pickNext(items, test, steps, estimate.theta);

  if (next) {
    await db
      .update(placementTests)
      .set({ steps, theta: estimate.theta, se: estimate.se, current: { slug: next.slug, groupIndex: next.groupIndex, servedAt: now.getTime() } })
      .where(eq(placementTests.id, test.id));
    const material = await groupMaterial(db, { slug: next.slug, groupIndex: next.groupIndex, type: next.type, difficulty: next.difficulty });
    if (!material) throw new Error("Question set not found");
    return { done: false, step: steps.length + 1, material };
  }

  const outcome = placementOutcome(estimate);
  const [saved] = await db
    .update(placementTests)
    .set({
      steps,
      status: "completed",
      finishedAt: now,
      current: null,
      theta: estimate.theta,
      se: estimate.se,
      band: outcome.band,
      bandLow: outcome.low,
      bandHigh: outcome.high,
      cefr: outcome.cefr,
      stopReason: shouldStop(steps.length, estimate, elapsed) ?? "no_items",
    })
    .where(eq(placementTests.id, test.id))
    .returning();
  // The placement decides where the path starts (a retake re-places the learner).
  await setLevel(db, userId, startingLevel(outcome.band));
  return { done: true, result: resultOf(saved)! };
}

// ---------- Calibration ----------

/**
 * Re-estimates item difficulties from every stored answer (all learners, all modes) and saves
 * them in questions.difficulty; items with too few answers keep their prior estimate.
 */
export async function calibrateBank(db: Db, opts: { minResponses?: number } = {}) {
  const items = await bankItems(db);
  const priors = new Map(items.map((i) => [String(i.questionId), i.prior]));
  const rows = await db
    .select({ person: attempts.userId, item: answers.questionId, awarded: answers.marksAwarded, marks: questions.marks })
    .from(answers)
    .innerJoin(attempts, eq(answers.attemptId, attempts.id))
    .innerJoin(questions, eq(answers.questionId, questions.id))
    .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
    .innerJoin(passages, eq(questionGroups.passageId, passages.id))
    // Shared bank only: answers on uploaded passages (feature 30) never calibrate difficulties or abilities.
    .where(inBank);
  const responses: Response[] = rows.map((r) => ({ person: r.person, item: String(r.item), marks: r.marks, awarded: r.awarded }));
  const result = calibrate(responses, priors, { minResponses: opts.minResponses });
  for (const [id, { b }] of result.items) await db.update(questions).set({ difficulty: b }).where(eq(questions.id, Number(id)));
  return { items: items.length, responses: responses.length, calibrated: result.items.size, persons: result.persons.size };
}
