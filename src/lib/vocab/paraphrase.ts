import type { Passage, QuestionGroup, QuestionItem, QuestionType } from "../content/schema";
import { itemPrompt } from "../practice/display";
import { mulberry32 } from "../lessons/progress";
import { normalizeWord, splitSentences, wordSpans } from "./words";

/**
 * Paraphrase hunter (feature 7): the learner sees the question's wording and must find the sentence
 * in the text that says the same thing in different words. Built from the bank's evidence quotes,
 * so every drill is checked content. The correct choice is recomputed on the server from the
 * question id and seed: the browser only ever gets the shuffled sentences.
 */

/** Types whose items are full statements or sentences, with evidence when the answer is in the text. */
export const PARAPHRASE_TYPES: QuestionType[] = [
  "true_false_not_given",
  "yes_no_not_given",
  "matching_information",
  "matching_features",
  "sentence_completion",
  "summary_completion",
];

export const CHOICES = 4;
const MIN_WORDS = 6;
/** At most this share of the question's content words may appear unchanged in the evidence sentence. */
export const MAX_SHARED = 0.7;

export type Drill = {
  /** Question wording as the learner sees it in the test. */
  prompt: string;
  candidates: string[];
  correct: number;
  /** For feedback: content words shared by prompt and evidence (the rest is the paraphrase). */
  shared: string[];
};

const STOP = new Set(
  "a an the of to in on at for by with from and or but is are was were be been being it its this that these those as than then there their they them he she his her we our you your i not no can could may might will would should has have had do does did so such into about over more most less very also which who whom what when where while how all any some many much one two".split(
    " ",
  ),
);

export const contentWords = (s: string) =>
  wordSpans(s)
    .map((w) => normalizeWord(w.word))
    .filter((w) => w.length > 2 && !STOP.has(w));

/**
 * Builds a drill for one item, or null if it cannot make a fair one (no evidence, prompt too short,
 * quote not found, or not enough other sentences).
 */
export function buildDrill(passage: Passage, group: QuestionGroup, item: QuestionItem, seed: number): Drill | null {
  if (!PARAPHRASE_TYPES.includes(group.type) || item.evidence.length === 0) return null;
  const prompt = itemPrompt(group, item).replace(/_____/g, "…").replace(/\s+/g, " ").trim();
  if (wordSpans(prompt).length < MIN_WORDS) return null;

  const all = passage.paragraphs.flatMap((p) => splitSentences(p.text).map((s) => ({ ...s, paragraph: p.label })));
  const ev = item.evidence[0];
  const evIndex = all.findIndex((s) => s.paragraph === ev.paragraph && s.text.includes(ev.quote.slice(0, Math.min(40, ev.quote.length))));
  if (evIndex === -1) return null;

  // Distractors: other sentences that are not evidence for this item and are long enough, nearest first
  // (same paragraph is harder: same topic, different claim).
  const evidenceTexts = item.evidence.map((e) => e.quote.slice(0, 30));
  const others = all
    .map((s, i) => ({ s, i }))
    .filter(({ s, i }) => i !== evIndex && wordSpans(s.text).length >= MIN_WORDS && !evidenceTexts.some((q) => s.text.includes(q)))
    .sort((a, b) => Math.abs(a.i - evIndex) - Math.abs(b.i - evIndex));
  if (others.length < CHOICES - 1) return null;

  const rand = mulberry32(seed);
  // Pick from the nearest six so the choice is not always the same neighbours.
  const pool = others.slice(0, 6);
  const distractors: string[] = [];
  while (distractors.length < CHOICES - 1) {
    const pick = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    distractors.push(pick.s.text);
  }
  const candidates = [all[evIndex].text, ...distractors];
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const promptWords = new Set(contentWords(prompt));
  const shared = [...new Set(contentWords(all[evIndex].text).filter((w) => promptWords.has(w)))];
  // A question that copies the text word for word trains matching, not paraphrase: skip it.
  if (promptWords.size === 0 || shared.length / promptWords.size > MAX_SHARED) return null;
  return { prompt, candidates, correct: candidates.indexOf(all[evIndex].text), shared };
}

/** Client-safe view: the shuffled sentences, without which one is right. */
export type PublicDrill = { prompt: string; candidates: string[] };
export const toPublicDrill = (d: Drill): PublicDrill => ({ prompt: d.prompt, candidates: d.candidates });
