import type { QuestionGroup, QuestionItem, QuestionType } from "../content/schema";
import { fitsWordLimit, normalizeAnswer } from "../content/text";
import type { ItemResponse } from "./types";

export const ERROR_TYPES = ["vocabulary", "paraphrase", "attention", "time", "strategy", "unknown"] as const;
export type ErrorType = (typeof ERROR_TYPES)[number];

/** Reasons the learner can pick after a wrong answer (feature 13 + 14). */
export const ERROR_TYPE_LABELS: Record<ErrorType, string> = {
  vocabulary: "I didn't know a key word",
  paraphrase: "I missed that the text said it differently",
  attention: "I misread or made a careless slip",
  time: "I ran out of time / guessed",
  strategy: "I wasn't sure how this question type works",
  unknown: "Not sure yet",
};

/**
 * First guess at why an answer was wrong. The learner can correct it in the reflection step.
 */
export function classifyError(group: QuestionGroup, item: QuestionItem, response: ItemResponse | null): ErrorType {
  if (response === null || (Array.isArray(response) && response.length === 0)) return "time";

  if (typeof response === "string" && "acceptedAnswers" in item && !("wordBank" in group && group.wordBank)) {
    const limit = "wordLimit" in group ? group.wordLimit : undefined;
    // Right word but too many words, or a near-miss spelling: careless.
    if (limit && !fitsWordLimit(response, limit)) return "attention";
    const r = normalizeAnswer(response);
    if (item.acceptedAnswers.some((a) => r.includes(normalizeAnswer(a)) || editDistance(r, normalizeAnswer(a)) <= 2))
      return "attention";
    return "vocabulary";
  }

  if (group.type === "true_false_not_given" || group.type === "yes_no_not_given") {
    const answer = (item as { answer: string }).answer;
    // Confusing FALSE/NO with NOT GIVEN is the classic strategy error.
    if (answer === "NOT_GIVEN" || response === "NOT_GIVEN") return "strategy";
    return "paraphrase";
  }

  if (group.type === "matching_headings") return "paraphrase";
  return "unknown";
}

/** Short tip per question type, shown with wrong answers ("explain the error type", feature 11). */
export const TYPE_TIPS: Record<QuestionType, string> = {
  true_false_not_given:
    "FALSE means the text says the opposite. NOT GIVEN means the text does not say it either way. Do not use your own knowledge.",
  yes_no_not_given:
    "These questions ask about the writer's opinion. NO means the writer disagrees; NOT GIVEN means the writer never gives a view on it.",
  multiple_choice:
    "Wrong options often repeat words from the text but change the meaning. Check every option against the exact sentence.",
  matching_information:
    "Look for the idea, not the same words: the paragraph usually paraphrases the statement.",
  matching_headings:
    "A heading sums up the whole paragraph. Read the first and last sentences and ignore headings that fit only one detail.",
  matching_features:
    "Find each name in the text first (scanning), then read the sentences around it carefully.",
  matching_sentence_endings:
    "The ending must fit the meaning and the grammar. Several endings may look grammatical; only one matches the text.",
  sentence_completion:
    "Copy the word exactly from the passage and check the word limit: extra words make the answer wrong.",
  summary_completion:
    "Summaries follow the order of the text. Find the section first, then match the paraphrased sentence.",
  note_completion: "Notes skip small words. Find the matching sentence and copy the missing word exactly.",
  table_completion: "Use the row and column headings to predict what kind of word (noun, number...) is missing.",
  flow_chart_completion: "Flow charts follow the steps of a process in order. Locate the first step, then move forward.",
  diagram_label_completion:
    "Diagram questions usually come from one paragraph. Find it, then match each label to its description.",
  short_answer: "Answer with words from the passage only, within the word limit; you do not need a full sentence.",
};

/** Levenshtein distance for short answers (used to spot spelling slips). */
export function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}
