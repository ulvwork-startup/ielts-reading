import type { QuestionType } from "../content/schema";
import { information, roundBand, thetaToBand, bandToCefr, type Estimate } from "./irt";

/**
 * Computerized adaptive placement test (feature 1).
 * One step = one question group (a testlet: 1–6 items on one passage). After each step the
 * ability estimate is updated and the next group is the one that tells us most at that ability.
 */

/** Rules for a ~15 minute test. */
export const PLACEMENT_RULES = {
  minSteps: 4,
  maxSteps: 6,
  /** Stop early once the estimate is this precise (in bands). */
  targetSe: 0.45,
  /** Time budget: after this, finish as soon as minTimedSteps are done. */
  timeLimitMs: 15 * 60 * 1000,
  minTimedSteps: 3,
  /** Groups with fewer items tell us too little for their reading time. */
  minItems: 3,
};

export type CandidateGroup = {
  slug: string;
  groupIndex: number;
  type: QuestionType;
  /** Passage band, for display and tie-breaking. */
  difficulty: number;
  items: { b: number; marks: number }[];
};

export type StepRecord = { slug: string; groupIndex: number; type: QuestionType };

/**
 * Picks the most informative group at the current ability, never reusing a passage and not
 * repeating a question type until every type has been used. A seeded random choice among the
 * best few keeps two learners at the same level from seeing exactly the same test.
 */
export function selectNextGroup(
  candidates: CandidateGroup[],
  theta: number,
  done: StepRecord[],
  random: () => number,
  topK = 3,
): CandidateGroup | null {
  const usedSlugs = new Set(done.map((d) => d.slug));
  const usedTypes = new Set(done.map((d) => d.type));
  let pool = candidates.filter((c) => !usedSlugs.has(c.slug) && c.items.length >= PLACEMENT_RULES.minItems);
  if (pool.length === 0) pool = candidates.filter((c) => !usedSlugs.has(c.slug));
  const fresh = pool.filter((c) => !usedTypes.has(c.type));
  if (fresh.length > 0) pool = fresh;
  if (pool.length === 0) return null;

  // Information per item, so long and short groups compete fairly on how well they target theta.
  const scored = pool
    .map((c) => ({ c, info: information(theta, c.items) / c.items.reduce((n, i) => n + i.marks, 0) }))
    .sort((a, b) => b.info - a.info || a.c.slug.localeCompare(b.c.slug) || a.c.groupIndex - b.c.groupIndex);
  const top = scored.slice(0, Math.min(topK, scored.length));
  return top[Math.floor(random() * top.length)].c;
}

export type StopReason = "precise" | "max_steps" | "time" | "no_items";

export function shouldStop(steps: number, estimate: Estimate, elapsedMs: number): StopReason | null {
  const r = PLACEMENT_RULES;
  if (steps >= r.maxSteps) return "max_steps";
  if (steps >= r.minTimedSteps && elapsedMs >= r.timeLimitMs) return "time";
  if (steps >= r.minSteps && estimate.se <= r.targetSe) return "precise";
  return null;
}

export type PlacementOutcome = {
  band: number;
  cefr: ReturnType<typeof bandToCefr>;
  /** Likely range (about 80% sure), in half bands. */
  low: number;
  high: number;
};

export function placementOutcome(estimate: Estimate): PlacementOutcome {
  const band = roundBand(thetaToBand(estimate.theta));
  return {
    band,
    cefr: bandToCefr(band),
    low: roundBand(thetaToBand(estimate.theta - 1.28 * estimate.se)),
    high: roundBand(thetaToBand(estimate.theta + 1.28 * estimate.se)),
  };
}
