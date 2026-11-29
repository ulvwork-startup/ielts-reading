/**
 * Mastery per skill, 0..1. A running average for the first few attempts,
 * then an exponential moving average so recent performance counts more (feature 3).
 */
export const MIN_ALPHA = 0.25;

export function updateMastery(previous: number, attemptsCount: number, score: number): number {
  const alpha = Math.max(1 / (attemptsCount + 1), MIN_ALPHA);
  const next = previous + alpha * (score - previous);
  return Math.min(1, Math.max(0, next));
}

/** Skill keys stored in skill_scores: the question type, and the sub-skill prefixed "skill:". */
export function skillKeys(type: string, skill: string): string[] {
  return [type, `skill:${skill}`];
}
