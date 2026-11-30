import type { QuestionType } from "../content/schema";
import type { ItemResponse } from "../practice/types";

/**
 * T/F/NG and Y/N/NG trainer (feature 9): choosing NOT GIVEN requires a short justification,
 * and the feedback addresses the three classic confusions explicitly.
 */
export const MIN_JUSTIFICATION_LENGTH = 10;

export const isJudgementType = (t: QuestionType) => t === "true_false_not_given" || t === "yes_no_not_given";

/** Item numbers answered NOT GIVEN without an adequate justification. */
export function missingJustifications(
  type: QuestionType,
  responses: Record<number, ItemResponse | undefined>,
  justifications: Record<number, string | undefined>,
  numbers: number[],
): number[] {
  if (!isJudgementType(type)) return [];
  return numbers.filter(
    (n) => responses[n] === "NOT_GIVEN" && (justifications[n]?.trim().length ?? 0) < MIN_JUSTIFICATION_LENGTH,
  );
}

/** Feedback on a judgement answer, focused on the NOT GIVEN distinction. */
export function judgementFeedback(type: QuestionType, response: string | null, correct: string): string {
  const yes = type === "yes_no_not_given" ? "YES" : "TRUE";
  const no = type === "yes_no_not_given" ? "NO" : "FALSE";
  const subject = type === "yes_no_not_given" ? "the writer's view" : "the text";
  if (response === correct) {
    if (correct === "NOT_GIVEN")
      return `Right. The passage discusses the topic but never confirms or contradicts this exact claim, so it is NOT GIVEN.`;
    return correct === yes
      ? `Right. ${cap(subject)} says the same thing in different words.`
      : `Right. ${cap(subject)} says the opposite, which is what ${no} means.`;
  }
  if (response === "NOT_GIVEN" && correct === no)
    return `Not quite. The text does deal with this claim and contradicts it. When the text says the opposite, the answer is ${no}, not NOT GIVEN.`;
  if (response === "NOT_GIVEN" && correct === yes)
    return `Not quite. The text does confirm this, using different words (a paraphrase). Look for the same meaning, not the same words.`;
  if (correct === "NOT_GIVEN" && response === no)
    return `Careful: ${no} needs a sentence that says the opposite. Here the text simply does not say it either way, so it is NOT GIVEN.`;
  if (correct === "NOT_GIVEN" && response === yes)
    return `Careful: the text may say something related, but it never states this claim. Do not fill the gap with your own knowledge: it is NOT GIVEN.`;
  if (response === null || response === "") return `No answer given. The correct answer is ${correct.replace("_", " ")}.`;
  return `${yes} and ${no} were swapped: check qualifiers (all/some, always/sometimes) and negatives in the key sentence.`;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
