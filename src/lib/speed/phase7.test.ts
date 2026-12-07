import { describe, expect, it } from "vitest";
import { SEED_PASSAGES } from "@/content/seed";
import { loadBank } from "@/content/bank";
import { countWords, gapNumbers } from "@/lib/content/text";
import { estimatedBand, MOCK_MAX_WORDS, MOCK_MIN_WORDS, offsetGroup, selectMockPassages, splitResponses, type MockCandidate } from "@/lib/mock/mock";
import { itemMarks } from "@/lib/content/schema";
import { timeReport } from "@/lib/practice/timing";
import { toPublicGroup } from "@/lib/practice/public";
import { buildScanDrill, buildSkimDrill, comprehensionNumbers, countsAsReading, wpmOf } from "./speed";

const BANK = [...SEED_PASSAGES, ...loadBank().map((b) => b.passage)];
const marksOf = (p: (typeof BANK)[number]) => p.questionGroups.reduce((n, g) => n + g.items.reduce((m, i) => m + itemMarks(i), 0), 0);

describe("reading speed", () => {
  it("computes words per minute", () => {
    expect(wpmOf(500, 120_000)).toBe(250);
    expect(wpmOf(500, 0)).toBe(0);
  });

  it("counts a reading only with at least 70% comprehension on 3+ questions, at a plausible speed", () => {
    expect(countsAsReading(3, 4, 250)).toBe(true);
    expect(countsAsReading(2, 4, 250)).toBe(false);
    expect(countsAsReading(2, 2, 250)).toBe(false);
    expect(countsAsReading(4, 4, 5000)).toBe(false); // clicked Done without reading
  });

  it("picks recall questions (no gap-fill) and is reproducible from the seed", () => {
    for (const p of SEED_PASSAGES) {
      const a = comprehensionNumbers(p, 7);
      expect(a).toEqual(comprehensionNumbers(p, 7));
      const types = a.map((n) => p.questionGroups.find((g) => g.items.some((i) => i.number === n))!.type);
      for (const t of types) expect(["true_false_not_given", "yes_no_not_given", "multiple_choice"]).toContain(t);
    }
    const enough = BANK.filter((p) => comprehensionNumbers(p, 1).length >= 3).length;
    expect(enough / BANK.length).toBeGreaterThan(0.6);
  });
});

describe("skimming and scanning drills", () => {
  const items = BANK.flatMap((p) => p.questionGroups.flatMap((g) => g.items.map((item) => ({ p, g, item }))));

  it("builds heading drills with the right heading among 4", () => {
    const drills = items.map(({ p, g, item }) => ({ g, item, d: buildSkimDrill(p, g, item, 3) })).filter((x) => x.d);
    expect(drills.length).toBeGreaterThan(20);
    for (const { g, item, d } of drills) {
      expect(d!.options).toHaveLength(4);
      const right = (g as Extract<typeof g, { type: "matching_headings" }>).headings.find((h) => h.key === (item as { answer: string }).answer)!.text;
      expect(d!.options[d!.correct]).toBe(right);
      expect(d!.seconds).toBeGreaterThanOrEqual(8);
    }
  });

  it("builds scan drills whose answer is the evidence paragraph", () => {
    const drills = items.map(({ g, item }) => ({ item, d: buildScanDrill(g, item) })).filter((x) => x.d);
    expect(drills.length).toBeGreaterThan(50);
    for (const { item, d } of drills) expect(d!.correctParagraph).toBe(item.evidence[0].paragraph);
  });
});

describe("time coach", () => {
  it("compares with the 20-minute target and names the slowest types", () => {
    const r = timeReport(
      [
        { number: 1, type: "matching_headings", marks: 1, correct: false, timeMs: 240_000 },
        { number: 2, type: "matching_headings", marks: 1, correct: true, timeMs: 200_000 },
        { number: 3, type: "true_false_not_given", marks: 1, correct: true, timeMs: 40_000 },
        { number: 4, type: "true_false_not_given", marks: 1, correct: false, timeMs: 5_000 },
      ],
      25 * 60 * 1000,
    );
    expect(r.overMs).toBe(5 * 60 * 1000);
    expect(r.slowest[0].type).toBe("matching_headings");
    expect(r.byType.find((t) => t.type === "true_false_not_given")!.overBudget).toBe(false);
    expect(r.rushedWrong).toEqual([4]);
    expect(r.advice).toMatch(/over 20 minutes/);
  });

  it("praises finishing in time", () => {
    const r = timeReport([{ number: 1, type: "short_answer", marks: 1, correct: true, timeMs: 30_000 }], 10 * 60 * 1000);
    expect(r.overMs).toBeLessThan(0);
    expect(r.advice).toMatch(/Good timing/);
  });
});

describe("mock test", () => {
  it("converts raw scores with the Academic table", () => {
    expect(estimatedBand(40)).toBe(9);
    expect(estimatedBand(30)).toBe(7);
    expect(estimatedBand(29)).toBe(6.5);
    expect(estimatedBand(23)).toBe(6);
    expect(estimatedBand(15)).toBe(5);
    expect(estimatedBand(2)).toBe(2);
    expect(estimatedBand(1)).toBe(1);
    expect(estimatedBand(0)).toBe(0);
  });

  const candidates: MockCandidate[] = BANK.map((p) => ({
    slug: p.slug,
    band: p.difficulty,
    marks: marksOf(p),
    topic: p.topic,
    words: countWords(p.paragraphs.map((x) => x.text).join(" ")),
    argumentative: p.questionGroups.some((g) => g.type === "yes_no_not_given"),
  }));

  it("prefers the official total length and an argumentative passage when the bank allows it", () => {
    for (const seed of [1, 2, 3]) {
      const picked = selectMockPassages(candidates, 7.5, seed)!;
      const words = picked.reduce((n, p) => n + (p.words ?? 0), 0);
      expect(words).toBeGreaterThanOrEqual(MOCK_MIN_WORDS);
      expect(words).toBeLessThanOrEqual(MOCK_MAX_WORDS);
      expect(picked.some((p) => p.argumentative)).toBe(true);
    }
  });

  it("picks 3 passages of rising difficulty with exactly 40 questions, near the level", () => {
    for (const level of [null, 4, 6, 7.5, 9]) {
      for (const seed of [1, 2, 3]) {
        const picked = selectMockPassages(candidates, level, seed)!;
        expect(picked).toHaveLength(3);
        expect(picked.reduce((n, p) => n + p.marks, 0)).toBe(40);
        expect(picked[0].band).toBeLessThanOrEqual(picked[1].band);
        expect(picked[1].band).toBeLessThanOrEqual(picked[2].band);
        expect(picked[0].band).toBeLessThan(picked[2].band);
        expect(new Set(picked.map((p) => p.slug)).size).toBe(3);
      }
    }
    const mid = selectMockPassages(candidates, 7, 4)!;
    expect(mid.every((p) => Math.abs(p.band - 7) <= 1)).toBe(true);
  });

  it("renumbers groups (items and {{n}} gaps) for continuous 1–40 numbering", () => {
    for (const p of SEED_PASSAGES)
      for (const g of p.questionGroups) {
        const shifted = offsetGroup(toPublicGroup(g), 20);
        expect(shifted.items.map((i) => i.number)).toEqual(g.items.map((i) => i.number + 20));
        const text = JSON.stringify(shifted);
        for (const n of gapNumbers(JSON.stringify(g))) expect(text).toContain(`{{${n + 20}}}`);
      }
  });

  it("splits 1–40 answers back into each passage's own numbering", () => {
    const parts = splitResponses({ 1: "A", 13: "B", 14: "C", 40: "D" }, [
      { slug: "a", offset: 0, marks: 13 },
      { slug: "b", offset: 13, marks: 13 },
      { slug: "c", offset: 26, marks: 14 },
    ]);
    expect(parts.map((p) => p.responses)).toEqual([{ 1: "A", 13: "B" }, { 1: "C" }, { 14: "D" }]);
  });
});
