import type { QuestionType } from "../content/schema";

/**
 * Time coach (feature 16): IELTS Academic gives 60 minutes for 3 passages, so about 20 minutes
 * per passage and 90 seconds per question. After each passage the learner sees where time went.
 */
export const PASSAGE_TARGET_MS = 20 * 60 * 1000;
export const QUESTION_TARGET_MS = 90 * 1000;

export type TimedItem = { number: number; type: QuestionType; marks: number; correct: boolean; timeMs: number | null };

export type TypeTime = { type: QuestionType; questions: number; avgMs: number; overBudget: boolean; accuracy: number };

export type TimeReport = {
  totalMs: number;
  targetMs: number;
  /** Positive when over the passage target. */
  overMs: number;
  perQuestionTargetMs: number;
  byType: TypeTime[];
  /** Types that took longest per question and went over budget, slowest first. */
  slowest: TypeTime[];
  /** Questions answered in under 10 seconds that were wrong: likely rushed. */
  rushedWrong: number[];
  advice: string;
};

export function timeReport(items: TimedItem[], totalMs: number, targetMs = PASSAGE_TARGET_MS): TimeReport {
  const marks = items.reduce((n, i) => n + i.marks, 0) || 1;
  // A passage gets 20 minutes whatever its length; the per-question budget follows from that.
  const perQuestionTargetMs = Math.min(QUESTION_TARGET_MS * 1.2, targetMs / marks);
  const groups = new Map<QuestionType, TimedItem[]>();
  for (const i of items) groups.set(i.type, [...(groups.get(i.type) ?? []), i]);
  const byType: TypeTime[] = [...groups.entries()].map(([type, list]) => {
    const timed = list.filter((i) => i.timeMs !== null);
    const qs = timed.reduce((n, i) => n + i.marks, 0);
    const avgMs = qs ? timed.reduce((n, i) => n + (i.timeMs ?? 0), 0) / qs : 0;
    return {
      type,
      questions: list.reduce((n, i) => n + i.marks, 0),
      avgMs,
      overBudget: avgMs > perQuestionTargetMs,
      accuracy: list.filter((i) => i.correct).length / list.length,
    };
  });
  byType.sort((a, b) => b.avgMs - a.avgMs);
  const slowest = byType.filter((t) => t.overBudget).slice(0, 2);
  const rushedWrong = items.filter((i) => !i.correct && i.timeMs !== null && i.timeMs < 10_000).map((i) => i.number);
  const overMs = totalMs - targetMs;
  const mins = `${Math.round(targetMs / 60000)} minutes`;
  const advice =
    overMs > 0
      ? slowest.length
        ? `You went over ${mins}. Practise the slowest type below: in the exam, move on after 90 seconds and come back later.`
        : `You went over ${mins}. Try skimming each passage first (about 2 minutes), then answer.`
      : rushedWrong.length >= 2
        ? "You finished in time but rushed some answers. Use the spare minutes to check the evidence."
        : `Good timing: you finished within ${mins}.`;
  return { totalMs, targetMs, overMs, perQuestionTargetMs, byType, slowest, rushedWrong, advice };
}
