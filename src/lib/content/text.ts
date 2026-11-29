import type { WordLimit } from "./schema";

/** Lower-case, trim, collapse whitespace, strip surrounding punctuation. Used for answer matching. */
export function normalizeAnswer(value: string): string {
  return value
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\s.,;:!?"'()]+|[\s.,;:!?"'()]+$/g, "");
}

const NUMBER_TOKEN = /^\d[\d,.]*%?$/;

/** Counts words and numbers the way IELTS word limits do ("20,000" is one number). */
export function countAnswerTokens(value: string): { words: number; numbers: number } {
  const tokens = normalizeAnswer(value).split(" ").filter(Boolean);
  let words = 0;
  let numbers = 0;
  for (const t of tokens) {
    if (NUMBER_TOKEN.test(t)) numbers++;
    else words++;
  }
  return { words, numbers };
}

/** True when the answer fits e.g. "NO MORE THAN TWO WORDS AND/OR A NUMBER". */
export function fitsWordLimit(value: string, limit: WordLimit): boolean {
  const { words, numbers } = countAnswerTokens(value);
  if (limit.allowNumber) return words <= limit.maxWords && numbers <= 1 && words + numbers >= 1;
  return numbers === 0 && words >= 1 && words <= limit.maxWords;
}

/** Human-readable IELTS instruction for a word limit. */
export function describeWordLimit(limit: WordLimit): string {
  const n = ["ONE", "TWO", "THREE", "FOUR", "FIVE"][limit.maxWords - 1];
  if (limit.maxWords === 1 && !limit.allowNumber) return "ONE WORD ONLY";
  const words = `${limit.maxWords === 1 ? "ONE WORD" : `NO MORE THAN ${n} WORDS`}`;
  return limit.allowNumber ? `${words} AND/OR A NUMBER` : words;
}

/** Finds the {{n}} gap numbers in a template string. */
export function gapNumbers(template: string): number[] {
  return [...template.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}
