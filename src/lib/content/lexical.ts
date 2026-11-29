import nawlFamilies from "../../content/wordlists/nawl.json";
import ngslFamilies from "../../content/wordlists/ngsl.json";

/**
 * Lexical profile of a text against NGSL (general, by 1000-word bands) and NAWL (academic).
 * Basis for feature 4: learners understand a text comfortably when they know ~95–98% of its words
 * (Hu & Nation 2000; Laufer & Ravenhorst-Kalovski 2010).
 */
export const BANDS = ["k1", "k2", "k3", "academic", "offList"] as const;
export type Band = (typeof BANDS)[number];

type Entry = { band: Exclude<Band, "offList">; headword: string };

let formIndex: Map<string, Entry> | null = null;

function index(): Map<string, Entry> {
  if (formIndex) return formIndex;
  const map = new Map<string, Entry>();
  (ngslFamilies as string[][]).forEach((family, i) => {
    const band = i < 1000 ? "k1" : i < 2000 ? "k2" : "k3";
    for (const form of family) if (!map.has(form)) map.set(form, { band, headword: family[0] });
  });
  for (const family of nawlFamilies as string[][])
    for (const form of family) if (!map.has(form)) map.set(form, { band: "academic", headword: family[0] });
  formIndex = map;
  return map;
}

/** Band of a single word form (lower-case), or "offList". */
export function bandOf(word: string): Band {
  return index().get(word.toLowerCase())?.band ?? "offList";
}

export type LexicalProfile = {
  /** Word tokens counted (proper nouns and numbers excluded). */
  tokens: number;
  properNouns: number;
  counts: Record<Band, number>;
  /** Cumulative coverage: share of tokens known by a learner who knows k1, k1–k2, k1–k3, NGSL+NAWL. */
  coverage: { k1: number; k2: number; k3: number; academic: number };
  /** Distinct word families/types (each counted once, so repeated topic words weigh less). */
  types: number;
  offListTypeShare: number;
  beyondK2TypeShare: number;
  /** Distinct off-list words, most frequent first (useful for glossaries and vocabulary work). */
  offListWords: string[];
  sentences: number;
  avgSentenceLength: number;
};

const WORD = /[A-Za-z]+(?:['’][A-Za-z]+)?/g;

/** Number words are not in NGSL but any learner reading IELTS knows them. */
const NUMBER_WORDS = new Set(
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred hundreds thousand thousands million millions billion billions first second third fourth fifth sixth seventh eighth ninth tenth twentieth hundredth thousandth".split(
    " ",
  ),
);

/** Crude family key for off-list words so "bee" and "bees" count as one type. */
const familyKey = (w: string) => (w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.replace(/(?<!s)s$/, ""));

export function lexicalProfile(paragraphs: string[]): LexicalProfile {
  const idx = index();
  const counts: Record<Band, number> = { k1: 0, k2: 0, k3: 0, academic: 0, offList: 0 };
  const offList = new Map<string, number>();
  const types = new Map<string, Band>();
  let properNouns = 0;
  let sentences = 0;
  let words = 0;

  // A capitalised word that never appears in lower case in the text is a name (even at a sentence start).
  const lowerSeen = new Set<string>();
  for (const text of paragraphs) for (const m of text.matchAll(WORD)) if (/^[a-z]/.test(m[0])) lowerSeen.add(m[0].toLowerCase());

  for (const text of paragraphs) {
    sentences += Math.max(1, (text.match(/[.!?](\s|$)/g) ?? []).length);
    for (const m of text.matchAll(WORD)) {
      words++;
      const raw = m[0].replace(/['’].*$/, ""); // "Germany's" -> "Germany", "don't" -> "don"
      const lower = raw.toLowerCase();
      if (lower.length === 1 && lower !== "a" && lower !== "i") continue;
      const capitalised = raw[0] !== raw[0].toLowerCase();
      const entry = idx.get(lower);
      if (capitalised && !lowerSeen.has(lower) && (!entry || raw !== raw.toUpperCase())) {
        const before = text.slice(0, m.index).trimEnd();
        const sentenceStart = before === "" || /[.!?:"'“‘(]$/.test(before);
        if (!entry || !sentenceStart) {
          properNouns++;
          continue;
        }
      }
      const band: Band = NUMBER_WORDS.has(lower) ? "k1" : (entry?.band ?? "offList");
      counts[band]++;
      types.set(band === "offList" ? `off:${familyKey(lower)}` : (entry?.headword ?? lower), band);
      if (band === "offList") offList.set(lower, (offList.get(lower) ?? 0) + 1);
    }
  }

  const tokens = BANDS.reduce((n, b) => n + counts[b], 0);
  const share = (n: number) => (tokens === 0 ? 1 : n / tokens);
  const typeBands = [...types.values()];
  const typeShare = (pred: (b: Band) => boolean) => (typeBands.length === 0 ? 0 : typeBands.filter(pred).length / typeBands.length);
  return {
    tokens,
    properNouns,
    counts,
    coverage: {
      k1: share(counts.k1),
      k2: share(counts.k1 + counts.k2),
      k3: share(counts.k1 + counts.k2 + counts.k3),
      academic: share(tokens - counts.offList),
    },
    types: typeBands.length,
    offListTypeShare: typeShare((b) => b === "offList"),
    beyondK2TypeShare: typeShare((b) => b !== "k1" && b !== "k2"),
    offListWords: [...offList.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([w]) => w),
    sentences,
    avgSentenceLength: sentences === 0 ? 0 : words / sentences,
  };
}

export type VocabularyLevel = "k1" | "k2" | "k3" | "academic" | "beyond";

/**
 * Smallest word list a reader must know to reach the given token coverage
 * (95% = minimal, 98% = comfortable unassisted reading).
 */
export function vocabularyNeeded(p: LexicalProfile, coverage: 0.95 | 0.98): VocabularyLevel {
  if (p.coverage.k1 >= coverage) return "k1";
  if (p.coverage.k2 >= coverage) return "k2";
  if (p.coverage.k3 >= coverage) return "k3";
  if (p.coverage.academic >= coverage) return "academic";
  return "beyond";
}

/**
 * Rough band estimate from vocabulary load (share of distinct words beyond the 2000 most frequent
 * NGSL families) and sentence length. Linear fit on the 63-passage bank (2026-11-29; RMSE 0.47 band,
 * 62/63 within ±1). The bank was written to target levels using sentence-length guidance, so the fit is
 * partly circular; it ignores topic familiarity and task difficulty. It is a sanity check against the
 * intended level, not the level itself. Recalibrate from real learner results (Phase 5).
 */
export function estimateDifficulty(p: LexicalProfile): number {
  const raw = 2.53 + 3.48 * p.beyondK2TypeShare + 0.165 * p.avgSentenceLength;
  return Math.min(9, Math.max(4, Math.round(raw * 2) / 2));
}

/** How far the estimate may drift from the intended level before a generated passage needs review. */
export const DIFFICULTY_TOLERANCE = 1.5;
