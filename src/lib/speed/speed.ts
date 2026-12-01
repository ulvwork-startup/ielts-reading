import type { Passage, QuestionGroup, QuestionItem, QuestionType } from "../content/schema";
import { mulberry32 } from "../lessons/progress";
import { itemPrompt } from "../practice/display";
import { countWords } from "../content/text";

/**
 * Reading speed and fluency (feature 15; Samuels 1979 on repeated reading).
 * Speed without understanding is not reading: a WPM reading counts only when the learner then
 * answers enough comprehension questions without looking back.
 */

export const COMPREHENSION_THRESHOLD = 0.7;
export const COMPREHENSION_ITEMS = 4;
/** Repeated reading: up to this many reads of the same text, then one comprehension check. */
export const MAX_ROUNDS = 3;
/** IELTS Academic: about 2,700 words and 40 questions in 60 minutes. Reading at ~250 WPM leaves time for the questions. */
export const TARGET_WPM = 250;

export const wpmOf = (words: number, ms: number) => (ms > 0 ? Math.round(words / (ms / 60000)) : 0);

/** Faster than this is skimming, not reading (even fast readers rarely read with understanding above ~700 WPM). */
export const MAX_READING_WPM = 800;

export const comprehensionOk = (correct: number, total: number) => total >= 3 && correct / total >= COMPREHENSION_THRESHOLD;

/** A reading counts when it was understood and is a plausible reading speed. */
export const countsAsReading = (correct: number, total: number, wpm: number) => comprehensionOk(correct, total) && wpm <= MAX_READING_WPM;

/** Types that can be answered from memory right after reading (no gaps to copy from the text). */
const RECALL_TYPES: QuestionType[] = ["true_false_not_given", "yes_no_not_given", "multiple_choice"];

/** Comprehension check items for a passage: single-answer recall questions, spread over the text. */
export function comprehensionNumbers(passage: Passage, seed: number): number[] {
  const pool = passage.questionGroups
    .filter((g) => RECALL_TYPES.includes(g.type) && !(g.type === "multiple_choice" && g.selectCount > 1))
    .flatMap((g) => g.items.map((i) => i.number));
  const rand = mulberry32(seed);
  const shuffled = [...pool].sort(() => rand() - 0.5);
  return shuffled.slice(0, COMPREHENSION_ITEMS).sort((a, b) => a - b);
}

export const passageWords = (p: Pick<Passage, "paragraphs">) => countWords(p.paragraphs.map((x) => x.text).join(" "));

/** WPM feedback band for the learner. */
export function speedLabel(wpm: number): string {
  if (wpm < 150) return "Slow: aim to read in phrases, not word by word.";
  if (wpm < 220) return "Steady: keep pushing towards 250 WPM.";
  if (wpm < 300) return "Good exam pace.";
  return "Fast: make sure comprehension keeps up.";
}

// ---------- Skimming: main idea of a paragraph in limited time ----------

export type SkimDrill = { paragraph: string; text: string; options: string[]; correct: number; seconds: number };

/** Seconds to skim a paragraph: about 400 WPM, never under 8 s. */
export const skimSeconds = (text: string) => Math.max(8, Math.round((countWords(text) / 400) * 60));

/**
 * Built from a matching-headings item: the paragraph is shown briefly, then hidden, and the learner
 * picks its heading from four. Rebuilt from item + seed on the server to check the answer.
 */
export function buildSkimDrill(passage: Passage, group: QuestionGroup, item: QuestionItem, seed: number): SkimDrill | null {
  if (group.type !== "matching_headings" || !("paragraph" in item) || !("answer" in item)) return null;
  const text = passage.paragraphs.find((p) => p.label === item.paragraph)?.text;
  const right = group.headings.find((h) => h.key === item.answer)?.text;
  if (!text || !right) return null;
  const others = group.headings.filter((h) => h.key !== item.answer).map((h) => h.text);
  if (others.length < 3) return null;
  const rand = mulberry32(seed);
  const distractors = [...others].sort(() => rand() - 0.5).slice(0, 3);
  const options = [right, ...distractors].sort(() => rand() - 0.5);
  return { paragraph: item.paragraph as string, text, options, correct: options.indexOf(right), seconds: skimSeconds(text) };
}

// ---------- Scanning: find where a detail is, fast ----------

const SCAN_TYPES: QuestionType[] = [
  "short_answer",
  "sentence_completion",
  "note_completion",
  "table_completion",
  "flow_chart_completion",
  "diagram_label_completion",
  "matching_information",
];

/** Target time to locate a detail in a passage. */
export const SCAN_TARGET_SECONDS = 30;

export type ScanDrill = { prompt: string; correctParagraph: string };

/** "Which paragraph contains this?" from an item whose evidence sits in one paragraph. */
export function buildScanDrill(group: QuestionGroup, item: QuestionItem): ScanDrill | null {
  if (!SCAN_TYPES.includes(group.type) || item.evidence.length === 0) return null;
  const paragraphs = new Set(item.evidence.map((e) => e.paragraph));
  if (paragraphs.size !== 1) return null;
  const prompt = itemPrompt(group, item).replace(/_____/g, "…").replace(/\s+/g, " ").trim();
  if (prompt.split(" ").length < 4) return null;
  return { prompt, correctParagraph: item.evidence[0].paragraph };
}
