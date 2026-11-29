import { describe, expect, it } from "vitest";
import { countAnswerTokens, describeWordLimit, fitsWordLimit, gapNumbers, normalizeAnswer } from "./text";

describe("normalizeAnswer", () => {
  it("lower-cases, trims and collapses spaces", () => {
    expect(normalizeAnswer("  Native   Wildflowers. ")).toBe("native wildflowers");
  });
  it("treats curly and straight apostrophes the same", () => {
    expect(normalizeAnswer("bee’s")).toBe(normalizeAnswer("bee's"));
  });
});

describe("word limits", () => {
  it("counts a formatted number as one number, not a word", () => {
    expect(countAnswerTokens("20,000")).toEqual({ words: 0, numbers: 1 });
    expect(countAnswerTokens("about 20,000 species")).toEqual({ words: 2, numbers: 1 });
  });

  it("ONE WORD ONLY rejects two words and numbers", () => {
    const limit = { maxWords: 1, allowNumber: false };
    expect(fitsWordLimit("nectar", limit)).toBe(true);
    expect(fitsWordLimit("the nectar", limit)).toBe(false);
    expect(fitsWordLimit("70", limit)).toBe(false);
  });

  it("TWO WORDS AND/OR A NUMBER allows both", () => {
    const limit = { maxWords: 2, allowNumber: true };
    expect(fitsWordLimit("20,000 bee species", limit)).toBe(true);
    expect(fitsWordLimit("five or six hours", limit)).toBe(false);
  });

  it("describes limits the way IELTS writes them", () => {
    expect(describeWordLimit({ maxWords: 1, allowNumber: false })).toBe("ONE WORD ONLY");
    expect(describeWordLimit({ maxWords: 1, allowNumber: true })).toBe("ONE WORD AND/OR A NUMBER");
    expect(describeWordLimit({ maxWords: 2, allowNumber: false })).toBe("NO MORE THAN TWO WORDS");
    expect(describeWordLimit({ maxWords: 3, allowNumber: true })).toBe("NO MORE THAN THREE WORDS AND/OR A NUMBER");
  });
});

describe("gapNumbers", () => {
  it("finds {{n}} placeholders in order", () => {
    expect(gapNumbers("a {{5}} b {{6}} c")).toEqual([5, 6]);
    expect(gapNumbers("no gaps")).toEqual([]);
  });
});
