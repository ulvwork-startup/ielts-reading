import type { QuestionType } from "../content/schema";
import { CORE_LESSONS, PASS_THRESHOLD } from "./content";

export const LESSON_STAGES = ["example", "guided", "independent", "passed"] as const;
export type LessonStage = (typeof LESSON_STAGES)[number];

export type LessonProgress = {
  type: QuestionType;
  stage: LessonStage;
  /** Best independent-practice score (0..1), null if never attempted. */
  bestScore: number | null;
  /** Independent-practice attempts; also rotates which bank groups are used. */
  attempts: number;
};

export type LessonEvent =
  | { kind: "example_done" }
  | { kind: "guided_done" }
  | { kind: "independent_result"; score: number };

export const newProgress = (type: QuestionType): LessonProgress => ({ type, stage: "example", bestScore: null, attempts: 0 });

const rank = (s: LessonStage) => LESSON_STAGES.indexOf(s);

/** Stages only move forward; a passed lesson stays passed when practised again. */
export function advance(p: LessonProgress, e: LessonEvent): LessonProgress {
  switch (e.kind) {
    case "example_done":
      return rank(p.stage) < rank("guided") ? { ...p, stage: "guided" } : p;
    case "guided_done":
      return rank(p.stage) < rank("independent") ? { ...p, stage: "independent" } : p;
    case "independent_result": {
      const bestScore = Math.max(p.bestScore ?? 0, e.score);
      const passed = p.stage === "passed" || e.score >= PASS_THRESHOLD;
      return { ...p, bestScore, attempts: p.attempts + 1, stage: passed ? "passed" : "independent" };
    }
  }
}

/** Interleaved practice opens once every core lesson is passed (feature 10). */
export function mixedUnlocked(progress: LessonProgress[]): boolean {
  const passed = new Set(progress.filter((p) => p.stage === "passed").map((p) => p.type));
  return CORE_LESSONS.every((t) => passed.has(t));
}

/** A question group in the bank that can be used for practice. */
export type GroupRef = { slug: string; groupIndex: number; type: QuestionType; difficulty: number };

const byEase = (a: GroupRef, b: GroupRef) => a.difficulty - b.difficulty || a.slug.localeCompare(b.slug) || a.groupIndex - b.groupIndex;

/**
 * Picks three different groups of one type: the easiest as the worked example, then rotating
 * groups for guided and independent practice so each retry uses new questions.
 */
export function pickLessonGroups(candidates: GroupRef[], attempts: number) {
  const sorted = [...candidates].sort(byEase);
  if (sorted.length === 0) return null;
  const example = sorted[0];
  const rest = sorted.length > 1 ? sorted.slice(1) : sorted;
  const guided = rest[(2 * attempts) % rest.length];
  const independent = rest[(2 * attempts + 1) % rest.length];
  return { example, guided, independent };
}

/** Small seeded RNG so plans are reproducible in tests. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Interleaved session: one question group per round, never the same type twice in a row,
 * only types the learner has passed, weaker types (lower mastery) chosen more often,
 * and no passage used twice.
 */
export function planMixedRounds(
  candidates: GroupRef[],
  passedTypes: QuestionType[],
  mastery: Map<string, number>,
  rounds: number,
  seed: number,
): GroupRef[] {
  const rand = mulberry32(seed);
  const types = passedTypes.filter((t) => candidates.some((c) => c.type === t));
  if (types.length === 0) return [];
  const plan: GroupRef[] = [];
  const usedSlugs = new Set<string>();

  for (let r = 0; r < rounds; r++) {
    const prev = plan.at(-1)?.type;
    const options = types.length > 1 ? types.filter((t) => t !== prev) : types;
    // Weight = 1.5 - mastery: a type at 0% mastery is 3x as likely as one at 100%.
    const weights = options.map((t) => 1.5 - Math.min(1, Math.max(0, mastery.get(t) ?? 0)));
    let pick = rand() * weights.reduce((a, b) => a + b, 0);
    let type = options[0];
    for (let i = 0; i < options.length; i++) {
      pick -= weights[i];
      if (pick <= 0) {
        type = options[i];
        break;
      }
    }
    const pool = candidates.filter((c) => c.type === type && !usedSlugs.has(c.slug));
    const fallback = candidates.filter((c) => c.type === type);
    const choices = pool.length ? pool : fallback;
    const group = choices[Math.floor(rand() * choices.length)];
    plan.push(group);
    usedSlugs.add(group.slug);
  }
  return plan;
}
