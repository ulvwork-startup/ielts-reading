/**
 * Word helpers for tap-a-word and the dictionary build (features 5, 6). Pure, no data imports.
 */

/** Word tokens with their character offsets (letters, inner apostrophes and hyphens). */
export function wordSpans(text: string): { word: string; start: number; end: number }[] {
  const spans: { word: string; start: number; end: number }[] = [];
  for (const m of text.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)) spans.push({ word: m[0], start: m.index!, end: m.index! + m[0].length });
  return spans;
}

/** The word at a character offset, or null when the offset is not inside a word. */
export function wordAt(text: string, offset: number): { word: string; start: number; end: number } | null {
  const spans = wordSpans(text);
  // Inside a word, or right at its end (a click on the last letter's right half).
  return spans.find((s) => offset >= s.start && offset < s.end) ?? spans.find((s) => offset === s.end) ?? null;
}

/** Lower-case form used for lookups: curly apostrophes normalised, possessive 's dropped. */
export function normalizeWord(word: string): string {
  return word
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/'s$/, "")
    .replace(/s'$/, "s");
}

const ABBREVIATIONS = /\b(?:e\.g|i\.e|etc|Dr|Mr|Mrs|Ms|Prof|St|vs|approx|c|no|Fig)\.$/i;

/** Sentences of a paragraph with their offsets. Keeps abbreviations and decimals inside a sentence. */
export function splitSentences(text: string): { text: string; start: number; end: number }[] {
  const out: { text: string; start: number; end: number }[] = [];
  let start = 0;
  const re = /[.!?]+["”’)]*(?=\s+["“(]?[A-Z0-9]|\s*$)/g;
  for (const m of text.matchAll(re)) {
    const end = m.index! + m[0].length;
    const candidate = text.slice(start, end);
    if (ABBREVIATIONS.test(candidate.trimEnd().replace(/[.!?]+["”’)]*$/, "."))) continue;
    pushTrimmed(out, text, start, end);
    start = end;
  }
  if (start < text.length) pushTrimmed(out, text, start, text.length);
  return out;
}

function pushTrimmed(out: { text: string; start: number; end: number }[], text: string, start: number, end: number) {
  let s = start;
  let e = end;
  while (s < e && /\s/.test(text[s])) s++;
  while (e > s && /\s/.test(text[e - 1])) e--;
  if (e > s) out.push({ text: text.slice(s, e), start: s, end: e });
}

/** The sentence containing a character offset. */
export function sentenceAt(text: string, offset: number): string {
  const sentences = splitSentences(text);
  return (sentences.find((s) => offset >= s.start && offset < s.end) ?? sentences.at(-1))?.text ?? text;
}

export type WordPos = "n" | "v" | "a" | "r";

/** WordNet "morphy" detachment rules: candidate base forms for an inflected word. */
const RULES: Record<WordPos, [string, string][]> = {
  n: [["s", ""], ["ses", "s"], ["xes", "x"], ["zes", "z"], ["ches", "ch"], ["shes", "sh"], ["men", "man"], ["ies", "y"]],
  v: [["s", ""], ["ies", "y"], ["es", "e"], ["es", ""], ["ed", "e"], ["ed", ""], ["ing", "e"], ["ing", ""]],
  a: [["er", ""], ["est", ""], ["er", "e"], ["est", "e"], ["ier", "y"], ["iest", "y"]],
  r: [],
};

/** Possible base forms of a word (the word itself first), before checking them against a dictionary. */
export function baseCandidates(word: string): string[] {
  const out = [word];
  for (const rules of Object.values(RULES))
    for (const [suffix, repl] of rules) {
      if (!word.endsWith(suffix) || word.length - suffix.length < 2) continue;
      const stem = word.slice(0, -suffix.length);
      out.push(stem + repl);
      // stopped → stop, bigger → big
      if (repl === "" && /([b-df-hj-np-tv-z])\1$/.test(stem)) out.push(stem.slice(0, -1));
    }
  return [...new Set(out)];
}
