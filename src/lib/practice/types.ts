import type { Evidence, QuestionType } from "../content/schema";

/** A learner's answer to one item: a single value, or several letters for "choose TWO" multiple choice. */
export type ItemResponse = string | string[];

/** Answers keyed by the item's first question number. */
export type Responses = Record<number, ItemResponse>;

/** 1 = guessing, 2 = unsure, 3 = sure */
export type Confidence = 1 | 2 | 3;

export const CONFIDENCE_LABELS: Record<Confidence, string> = { 1: "Guess", 2: "Unsure", 3: "Sure" };

export type ItemResult = {
  number: number;
  /** Last question number covered by this item (same as number unless multi-mark). */
  lastNumber: number;
  type: QuestionType;
  correct: boolean;
  marksAwarded: number;
  maxMarks: number;
  response: ItemResponse | null;
  /** Human-readable correct answer, e.g. "NOT GIVEN", "iii", "nectar". */
  correctAnswer: string;
  evidence: Evidence[];
};
