import data from "../../content/dictionary/oewn.json";
import { POS_LABELS, type DictionaryFile, type Sense } from "./dictionary-types";
import { normalizeWord, type WordPos } from "./words";

/**
 * Dictionary lookup for tap-a-word (feature 6). Server only: import it from server code (src/db, actions) and never
 * from a client component, so the 2 MB file never ships to the browser.
 * Data: Open English WordNet (CC BY 4.0), see src/content/dictionary/ATTRIBUTION.md.
 */
const dict = data as unknown as DictionaryFile;

export type LookupSense = { pos: WordPos; posLabel: string; definition: string; example?: string };
export type LookupEntry = { lemma: string; ipa?: string; senses: LookupSense[] };
export type LookupResult = { query: string; entries: LookupEntry[] };

/** Inflections tell us the likely part of speech: "studied" is a verb before it is anything else. */
function posOrder(form: string, lemma: string): WordPos[] {
  if (form !== lemma && /(ed|ing)$/.test(form)) return ["v", "a", "n", "r"];
  if (form !== lemma && /(er|est)$/.test(form)) return ["a", "r", "n", "v"];
  if (/ly$/.test(form)) return ["r", "a", "n", "v"];
  // Irregular forms (went → go, began → begin) are mostly verbs; plurals (mice → mouse) end up nouns anyway.
  if (form !== lemma && !/s$/.test(form)) return ["v", "n", "a", "r"];
  return ["n", "v", "a", "r"];
}

const MAX_SENSES_SHOWN = 4;

const NOUN_BEFORE = new Set(
  "the a an this that these those his her its their our my your some many few several each every no any such other".split(" "),
);
const VERB_BEFORE = new Set(
  "he she it they we i you who to can could will would shall should may might must not also often never always rarely usually still only then".split(" "),
);
const OBJECT_AFTER = new Set("the a an her his its their them him us me our my your this these those some".split(" "));

/** Neighbouring words in the sentence: enough to tell "the studies" from "she studies the". */
export type WordContext = { prev?: string; next?: string };

function contextOrder(order: WordPos[], ctx: WordContext | undefined): WordPos[] {
  if (!ctx) return order;
  const prev = ctx.prev?.toLowerCase();
  const next = ctx.next?.toLowerCase();
  const first: WordPos | null =
    prev && NOUN_BEFORE.has(prev) ? "n" : (prev && VERB_BEFORE.has(prev)) || (next && OBJECT_AFTER.has(next)) ? "v" : null;
  return first ? [first, ...order.filter((p) => p !== first)] : order;
}

export function lookupWord(word: string, ctx?: WordContext): LookupResult {
  const query = normalizeWord(word);
  const lemmas = dict.forms[query] ?? (dict.words[query] ? [query] : []);
  const entries: LookupEntry[] = [];
  for (const lemma of lemmas) {
    const e = dict.words[lemma];
    if (!e) continue;
    const senses: LookupSense[] = [];
    for (const pos of contextOrder(posOrder(query, lemma), ctx)) {
      const list: Sense[] = e.pos[pos] ?? [];
      // Up to two senses per part of speech, so a word that is both noun and verb shows both.
      for (const s of list.slice(0, 2)) senses.push({ pos, posLabel: POS_LABELS[pos], definition: s.d, example: s.x });
    }
    entries.push({ lemma, ipa: e.ipa, senses: senses.slice(0, MAX_SENSES_SHOWN) });
  }
  return { query, entries };
}

/** Short definition stored on a review card: the first sense of the first lemma. */
export function primaryDefinition(r: LookupResult): { lemma: string; pos: WordPos; definition: string } | null {
  const e = r.entries[0];
  const s = e?.senses[0];
  return e && s ? { lemma: e.lemma, pos: s.pos, definition: s.definition } : null;
}
