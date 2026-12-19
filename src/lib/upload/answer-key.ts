import { z } from "zod";
import type { QuestionGroup } from "../content/schema";

/**
 * File mode (feature 35): a teacher keeps an upload as a file (no AI reading) and types only the answer key.
 * Students read the questions on the file and answer on an answer sheet in the app, which is graded like any passage.
 * Each row is one question, numbered 1..N in order. Neighbouring rows of the same kind (and the same choice list or
 * word limit) become one question group, so the existing screens, grading and teacher analysis work unchanged.
 */
export const KEY_KINDS = ["tfng", "ynng", "choice", "words"] as const;
export type KeyKind = (typeof KEY_KINDS)[number];

export const KEY_KIND_LABELS: Record<KeyKind, string> = {
  tfng: "True / False / Not Given",
  ynng: "Yes / No / Not Given",
  choice: "Letter or number from a list",
  words: "Words (gap, short answer)",
};

/** Choice lists students pick from: letters A, B, C... or roman numerals i, ii, iii... (headings). */
export const CHOICE_STYLES = ["letters", "roman"] as const;
export type ChoiceStyle = (typeof CHOICE_STYLES)[number];

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii", "xiii", "xiv", "xv"];
export const MIN_CHOICES = 2;
export const MAX_CHOICES = 15;
export const MAX_KEY_ROWS = 60;

export function choiceKeys(style: ChoiceStyle, count: number): string[] {
  const n = Math.min(MAX_CHOICES, Math.max(MIN_CHOICES, Math.round(count)));
  return style === "roman" ? ROMAN.slice(0, n) : Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
}

export const KeyRowSchema = z.object({
  kind: z.enum(KEY_KINDS),
  /** TRUE/FALSE/NOT GIVEN, YES/NO/NOT GIVEN, a choice key, or accepted words separated by "/". */
  answer: z.string().max(300),
  /** Choice rows: the list students choose from. */
  style: z.enum(CHOICE_STYLES).default("letters"),
  choices: z.number().int().min(MIN_CHOICES).max(MAX_CHOICES).default(4),
  /** Word rows: NO MORE THAN n WORDS (1–5). */
  maxWords: z.number().int().min(1).max(5).default(3),
});
export type KeyRow = z.infer<typeof KeyRowSchema>;
export const KeyRowsSchema = z.array(KeyRowSchema).max(MAX_KEY_ROWS);

export const emptyKeyRow = (kind: KeyKind = "tfng"): KeyRow => ({ kind, answer: "", style: "letters", choices: 4, maxWords: 3 });

const judgement = (answer: string, yes: string, no: string) => {
  const a = answer.trim().toUpperCase().replace(/[\s_]+/g, " ");
  if (a === yes || a === yes[0]) return yes;
  if (a === no || a === no[0]) return no;
  if (a === "NOT GIVEN" || a === "NG") return "NOT_GIVEN";
  return null;
};

/** The choice key an answer names (letters case-insensitive: "b" → "B"; roman numerals lower-case), or null. */
function choiceAnswer(row: KeyRow): string | null {
  const keys = choiceKeys(row.style, row.choices);
  const a = row.answer.trim();
  const norm = row.style === "roman" ? a.toLowerCase() : a.toUpperCase();
  return keys.includes(norm) ? norm : null;
}

const acceptedWords = (answer: string) =>
  answer
    .split("/")
    .map((a) => a.trim())
    .filter(Boolean);

/** Problems that stop the key from being published (empty list = ready). */
export function answerKeyProblems(rows: KeyRow[]): string[] {
  if (rows.length === 0) return ["Add at least one question."];
  const out: string[] = [];
  rows.forEach((row, i) => {
    const n = i + 1;
    if (!row.answer.trim()) return void out.push(`Question ${n}: add the answer.`);
    if (row.kind === "tfng" && !judgement(row.answer, "TRUE", "FALSE")) out.push(`Question ${n}: the answer must be TRUE, FALSE or NOT GIVEN.`);
    if (row.kind === "ynng" && !judgement(row.answer, "YES", "NO")) out.push(`Question ${n}: the answer must be YES, NO or NOT GIVEN.`);
    if (row.kind === "choice" && !choiceAnswer(row)) {
      const keys = choiceKeys(row.style, row.choices);
      out.push(`Question ${n}: the answer must be one of ${keys[0]}–${keys[keys.length - 1]}.`);
    }
    if (row.kind === "words" && acceptedWords(row.answer).length === 0) out.push(`Question ${n}: add the answer.`);
  });
  return out;
}

const WORDS = ["ONE WORD", "TWO WORDS", "THREE WORDS", "FOUR WORDS", "FIVE WORDS"];
/** The prompt of every item: the question itself is on the file. */
const ON_FILE = "See the question on the file.";

/** Answer-key rows → question groups in the content contract, numbered 1..N. Call only when answerKeyProblems is empty. */
export function answerKeyToGroups(rows: KeyRow[]): QuestionGroup[] {
  const groups: QuestionGroup[] = [];
  let prev: { row: KeyRow; group: QuestionGroup } | null = null;
  rows.forEach((row, i) => {
    const number = i + 1;
    const same =
      prev &&
      prev.row.kind === row.kind &&
      (row.kind !== "choice" || (prev.row.style === row.style && prev.row.choices === row.choices)) &&
      (row.kind !== "words" || prev.row.maxWords === row.maxWords);
    if (!same) {
      const group: QuestionGroup =
        row.kind === "tfng"
          ? { type: "true_false_not_given", instructions: "Write TRUE, FALSE or NOT GIVEN for each statement on the file.", items: [] }
          : row.kind === "ynng"
            ? { type: "yes_no_not_given", instructions: "Write YES, NO or NOT GIVEN for each statement on the file.", items: [] }
            : row.kind === "choice"
              ? { type: "multiple_choice", selectCount: 1, instructions: "Choose the correct answer from the list on the file.", items: [] }
              : {
                  type: "short_answer",
                  wordLimit: { maxWords: row.maxWords, allowNumber: true },
                  instructions: `Write NO MORE THAN ${WORDS[row.maxWords - 1]} AND/OR A NUMBER for each answer.`,
                  items: [],
                };
      groups.push(group);
      prev = { row, group };
    }
    const g = prev!.group;
    const common = { number, skill: "detail" as const, evidence: [] };
    switch (g.type) {
      case "true_false_not_given":
        g.items.push({ ...common, statement: ON_FILE, answer: judgement(row.answer, "TRUE", "FALSE") as "TRUE" });
        break;
      case "yes_no_not_given":
        g.items.push({ ...common, statement: ON_FILE, answer: judgement(row.answer, "YES", "NO") as "YES" });
        break;
      case "multiple_choice":
        g.items.push({
          ...common,
          question: ON_FILE,
          // The file shows what each choice says; the answer sheet shows only the keys.
          options: choiceKeys(row.style, row.choices).map((key) => ({ key, text: key })),
          // Grading compares upper-case keys (src/lib/practice/grading.ts), so "iv" is stored as "IV".
          answer: [choiceAnswer(row)!.toUpperCase()],
        });
        break;
      case "short_answer":
        g.items.push({ ...common, question: ON_FILE, acceptedAnswers: acceptedWords(row.answer) });
        break;
    }
  });
  return groups;
}

/** The single paragraph stored for a file passage: the app needs one, students see the file instead. */
export const FILE_PASSAGE_TEXT = "This passage is a file. Open it to read the text and the questions.";
