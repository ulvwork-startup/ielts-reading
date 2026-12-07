import type { QuestionGroup } from "../content/schema";
import { mulberry32 } from "../lessons/progress";
import type { PublicQuestionGroup } from "../practice/public";

/** Full mock test in the real Academic format (feature 17). */
export const MOCK_DURATION_MS = 60 * 60 * 1000;
export const MOCK_QUESTIONS = 40;
/** Answers that arrive this long after the deadline (network delay) are still accepted. */
export const SUBMIT_GRACE_MS = 2 * 60 * 1000;

/**
 * Academic Reading raw score → band, as commonly published by IELTS partners. Used as an
 * ESTIMATE only: the real conversion varies slightly from test to test.
 */
export const ACADEMIC_BAND_TABLE: [minScore: number, band: number][] = [
  [39, 9],
  [37, 8.5],
  [35, 8],
  [33, 7.5],
  [30, 7],
  [27, 6.5],
  [23, 6],
  [19, 5.5],
  [15, 5],
  [13, 4.5],
  [10, 4],
  [8, 3.5],
  [6, 3],
  [4, 2.5],
  [2, 2],
  // Band 0 means "did not attempt": anyone who answered something correctly gets at least band 1.
  [1, 1],
  [0, 0],
];

export function estimatedBand(score: number): number {
  return ACADEMIC_BAND_TABLE.find(([min]) => score >= min)![1];
}

/** Official total text length of the three sections (docs/IELTS-SPEC.md). */
export const MOCK_MIN_WORDS = 2150;
export const MOCK_MAX_WORDS = 2750;

export type MockCandidate = {
  slug: string;
  band: number;
  marks: number;
  topic: string;
  practised?: boolean;
  /** Passage length in words. */
  words?: number;
  /** Has a Yes/No/Not Given group, i.e. the writer argues a view: our proxy for "detailed logical argument". */
  argumentative?: boolean;
};

/**
 * Three passages of rising difficulty around the learner's level with exactly 40 questions.
 * Passage bands target level −0.5, level, level +0.5 (kept between 5.5 and 8.5, where passages
 * have real-test length); unpractised passages and different topics are preferred. Official rules
 * are preferred as far as the bank allows: 2,150–2,750 words in total and at least one argumentative text.
 */
export function selectMockPassages(candidates: MockCandidate[], level: number | null, seed: number): MockCandidate[] | null {
  const centre = Math.min(8, Math.max(6, level ?? 6));
  const targets = [centre - 0.5, centre, centre + 0.5];
  const rand = mulberry32(seed);
  const pool = [...candidates].sort(() => rand() - 0.5);
  let best: { combo: MockCandidate[]; cost: number } | null = null;
  for (const a of pool)
    for (const b of pool)
      for (const c of pool) {
        if (a.band > b.band || b.band > c.band || a === b || b === c || a === c) continue;
        if (a.marks + b.marks + c.marks !== MOCK_QUESTIONS) continue;
        if (a.band === c.band) continue; // must rise in difficulty
        const combo = [a, b, c];
        const cost =
          combo.reduce((s, x, i) => s + Math.abs(x.band - targets[i]), 0) +
          combo.filter((x) => x.practised).length * 0.75 +
          (new Set(combo.map((x) => x.topic)).size < 3 ? 1 : 0) +
          lengthPenalty(combo) +
          (combo.some((x) => x.argumentative !== false) ? 0 : 0.75);
        if (!best || cost < best.cost) best = { combo, cost };
      }
  return best?.combo ?? null;
}

/** 0 inside the official word range, then 0.5 per 100 words outside it (unknown lengths are not penalised). */
function lengthPenalty(combo: MockCandidate[]): number {
  if (combo.some((x) => x.words === undefined)) return 0;
  const total = combo.reduce((s, x) => s + (x.words ?? 0), 0);
  const off = total < MOCK_MIN_WORDS ? MOCK_MIN_WORDS - total : total > MOCK_MAX_WORDS ? total - MOCK_MAX_WORDS : 0;
  return (off / 100) * 0.5;
}

/** Renumbers a group for the mock's continuous 1–40 numbering: item numbers and {{n}} gaps in any text. */
export function offsetGroup<G extends PublicQuestionGroup | QuestionGroup>(group: G, offset: number): G {
  if (offset === 0) return group;
  const shift = (v: unknown, key?: string): unknown => {
    if (typeof v === "string") return v.replace(/\{\{(\d+)\}\}/g, (_m, n) => `{{${Number(n) + offset}}}`);
    if (typeof v === "number" && key === "number") return v + offset;
    if (Array.isArray(v)) return v.map((x) => shift(x));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shift(x, k)]));
    return v;
  };
  return shift(group) as G;
}

/** Splits mock responses (global numbers) back into per-passage responses (local numbers). */
export function splitResponses<T>(responses: Record<number, T>, refs: { slug: string; offset: number; marks: number }[]) {
  return refs.map((ref) => {
    const local: Record<number, T> = {};
    for (const [k, v] of Object.entries(responses)) {
      const n = Number(k) - ref.offset;
      if (n >= 1 && n <= ref.marks) local[n] = v;
    }
    return { slug: ref.slug, responses: local };
  });
}
