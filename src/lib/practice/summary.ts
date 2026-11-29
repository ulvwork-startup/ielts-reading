import type { QuestionType } from "../content/schema";
import type { Confidence } from "./types";

type SummaryItem = {
  type: QuestionType;
  marksAwarded: number;
  maxMarks: number;
  correct: boolean;
  confidence: Confidence | null;
};

/** Score breakdown per question type and calibration per confidence level (feature 12). */
export function summarize(items: SummaryItem[]) {
  const byType = new Map<QuestionType, { type: QuestionType; marks: number; max: number }>();
  for (const i of items) {
    const row = byType.get(i.type) ?? { type: i.type, marks: 0, max: 0 };
    row.marks += i.marksAwarded;
    row.max += i.maxMarks;
    byType.set(i.type, row);
  }

  const byConfidence = ([3, 2, 1] as Confidence[]).map((level) => {
    const rated = items.filter((i) => i.confidence === level);
    return { confidence: level, correct: rated.filter((i) => i.correct).length, total: rated.length };
  });

  // Overconfident = marked "Sure" but wrong: the most useful calibration signal.
  const sureButWrong = items.filter((i) => i.confidence === 3 && !i.correct).length;

  return { byType: [...byType.values()], byConfidence, sureButWrong };
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
