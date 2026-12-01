import type { WordPos } from "./words";

/** One sense: a definition and at most one short example. */
export type Sense = { d: string; x?: string };

/** One lemma in the dictionary file, by part of speech, senses in WordNet frequency order. */
export type DictEntry = { ipa?: string; pos: Partial<Record<WordPos, Sense[]>> };

/** Shape of src/content/dictionary/oewn.json. */
export type DictionaryFile = {
  source: string;
  /** lemma → entry */
  words: Record<string, DictEntry>;
  /** inflected or variant form → lemma(s), only where the form is not itself a lemma or has other lemmas too */
  forms: Record<string, string[]>;
};

export const POS_LABELS: Record<WordPos, string> = { n: "noun", v: "verb", a: "adjective", r: "adverb" };
