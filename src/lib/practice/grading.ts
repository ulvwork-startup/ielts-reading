import { itemMarks, type Passage, type QuestionGroup, type QuestionItem, type WordLimit } from "../content/schema";
import { fitsWordLimit, normalizeAnswer } from "../content/text";
import type { ItemResponse, ItemResult, Responses } from "./types";

const NUMBER_WORDS: Record<string, string> = Object.fromEntries(
  [
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty",
  ]
    .flatMap((s) => s.split(" "))
    .map((w, i) => [w, String(i)])
    .concat([["thirty", "30"], ["forty", "40"], ["fifty", "50"], ["sixty", "60"], ["seventy", "70"], ["eighty", "80"], ["ninety", "90"], ["hundred", "100"]]),
);

/**
 * Canonical form for comparing typed answers: normalized, thousands separators removed, and number words written
 * as figures (IELTS accepts numbers "using figures (1, 2, etc.) or words (one, two, etc.)").
 */
function withoutThousandsSeparators(value: string): string {
  return normalizeAnswer(value).replace(/(\d)[,\s](?=\d{3}\b)/g, "$1");
}

function canonical(value: string): string {
  return withoutThousandsSeparators(value)
    .split(" ")
    .map((w) => NUMBER_WORDS[w] ?? w)
    .join(" ");
}

/** True when a typed answer matches one accepted answer and respects the word limit (IELTS marks over-limit answers wrong). */
export function textAnswerMatches(response: string, accepted: string[], limit?: WordLimit): boolean {
  if (!response.trim()) return false;
  // The limit applies to what was typed ("two weeks" is two words); "20 000" is one number.
  if (limit && !fitsWordLimit(withoutThousandsSeparators(response), limit)) return false;
  const r = canonical(response);
  return accepted.some((a) => canonical(a) === r);
}

const asString = (r: ItemResponse | undefined): string => (typeof r === "string" ? r : "");
const asArray = (r: ItemResponse | undefined): string[] => (Array.isArray(r) ? r : typeof r === "string" && r ? [r] : []);

/** Grades one item. Pure and deterministic; the single source of truth for scoring. */
export function gradeItem(group: QuestionGroup, item: QuestionItem, response: ItemResponse | undefined) {
  const maxMarks = itemMarks(item);
  let marksAwarded = 0;

  switch (group.type) {
    case "true_false_not_given":
    case "yes_no_not_given":
    case "matching_information":
    case "matching_headings":
    case "matching_features":
    case "matching_sentence_endings": {
      const answer = (item as { answer: string }).answer;
      marksAwarded = asString(response).trim().toUpperCase() === answer.toUpperCase() ? 1 : 0;
      break;
    }

    case "multiple_choice": {
      const answer = (item as { answer: string[] }).answer;
      const chosen = [...new Set(asArray(response).map((r) => r.trim().toUpperCase()))];
      // Choosing more letters than asked scores nothing, as in the real test.
      marksAwarded = chosen.length > group.selectCount ? 0 : chosen.filter((c) => answer.includes(c)).length;
      break;
    }

    case "summary_completion": {
      const accepted = (item as { acceptedAnswers: string[] }).acceptedAnswers;
      if (group.wordBank) {
        marksAwarded = asString(response).trim().toUpperCase() === accepted[0].toUpperCase() ? 1 : 0;
      } else {
        marksAwarded = textAnswerMatches(asString(response), accepted, group.wordLimit) ? 1 : 0;
      }
      break;
    }

    case "sentence_completion":
    case "note_completion":
    case "table_completion":
    case "flow_chart_completion":
    case "diagram_label_completion":
    case "short_answer": {
      const accepted = (item as { acceptedAnswers: string[] }).acceptedAnswers;
      marksAwarded = textAnswerMatches(asString(response), accepted, group.wordLimit) ? 1 : 0;
      break;
    }
  }

  return { marksAwarded, maxMarks, correct: marksAwarded === maxMarks };
}

/** Display string for the correct answer, shown after submitting. */
export function describeCorrectAnswer(group: QuestionGroup, item: QuestionItem): string {
  const withText = (key: string, options: { key: string; text: string }[]) => {
    const o = options.find((x) => x.key === key);
    return o ? `${key}: ${o.text}` : key;
  };
  switch (group.type) {
    case "true_false_not_given":
    case "yes_no_not_given":
      return (item as { answer: string }).answer.replace("_", " ");
    case "multiple_choice":
      return (item as { answer: string[] }).answer.join(", ");
    case "matching_information":
      return `Paragraph ${(item as { answer: string }).answer}`;
    case "matching_headings":
      return withText((item as { answer: string }).answer, group.headings);
    case "matching_features":
      return withText((item as { answer: string }).answer, group.features);
    case "matching_sentence_endings":
      return withText((item as { answer: string }).answer, group.endings);
    case "summary_completion":
      if (group.wordBank) return withText((item as { acceptedAnswers: string[] }).acceptedAnswers[0], group.wordBank);
      return (item as { acceptedAnswers: string[] }).acceptedAnswers[0];
    default:
      return (item as { acceptedAnswers: string[] }).acceptedAnswers[0];
  }
}

/** The full answer key as responses (first accepted answer each). Used by tests. */
export function answerKey(passage: Pick<Passage, "questionGroups">): Responses {
  const key: Responses = {};
  for (const group of passage.questionGroups)
    for (const item of group.items) key[item.number] = "acceptedAnswers" in item ? item.acceptedAnswers[0] : item.answer;
  return key;
}

export function isAnswered(response: ItemResponse | undefined): boolean {
  return Array.isArray(response) ? response.length > 0 : !!response?.trim();
}

/** Grades every item of a passage. */
export function gradePassage(passage: Pick<Passage, "questionGroups">, responses: Responses) {
  const results: (ItemResult & { group: QuestionGroup; item: QuestionItem })[] = [];
  for (const group of passage.questionGroups) {
    for (const item of group.items) {
      const response = responses[item.number];
      const g = gradeItem(group, item, response);
      results.push({
        number: item.number,
        lastNumber: item.number + g.maxMarks - 1,
        type: group.type,
        ...g,
        response: isAnswered(response) ? response : null,
        correctAnswer: describeCorrectAnswer(group, item),
        evidence: item.evidence,
        group,
        item,
      });
    }
  }
  const score = results.reduce((n, r) => n + r.marksAwarded, 0);
  const maxScore = results.reduce((n, r) => n + r.maxMarks, 0);
  return { results, score, maxScore };
}
