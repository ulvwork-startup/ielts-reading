import { describe, expect, it } from "vitest";
import { findQuote, segmentText, trimRange } from "./highlights";
import { formatDuration, summarize } from "./summary";

describe("segmentText", () => {
  const text = "The quick brown fox jumps";

  it("returns the whole text when there are no ranges", () => {
    expect(segmentText(text, [])).toEqual([{ text, start: 0, end: text.length, userIds: [], evidence: false }]);
  });

  it("splits overlapping user highlights and evidence", () => {
    const segs = segmentText(text, [
      { start: 4, end: 15, kind: "user", id: "h1" },
      { start: 10, end: 19, kind: "evidence" },
    ]);
    expect(segs.map((s) => [s.text, s.userIds, s.evidence])).toEqual([
      ["The ", [], false],
      ["quick ", ["h1"], false],
      ["brown", ["h1"], true],
      [" fox", [], true],
      [" jumps", [], false],
    ]);
    expect(segs.map((s) => s.text).join("")).toBe(text);
  });

  it("ignores empty or out-of-bounds ranges", () => {
    const segs = segmentText(text, [
      { start: 5, end: 5, kind: "user", id: "x" },
      { start: 20, end: 99, kind: "user", id: "y" },
    ]);
    expect(segs.map((s) => s.text).join("")).toBe(text);
    expect(segs.at(-1)).toMatchObject({ text: "jumps", userIds: ["y"] });
  });
});

describe("findQuote / trimRange", () => {
  it("locates quotes", () => {
    expect(findQuote("abc def", "def")).toEqual({ start: 4, end: 7 });
    expect(findQuote("abc", "zzz")).toBeNull();
  });

  it("trims whitespace and normalises reversed selections", () => {
    expect(trimRange("  hello  ", 9, 0)).toEqual({ start: 2, end: 7 });
    expect(trimRange("   ", 0, 3)).toBeNull();
  });
});

describe("summarize", () => {
  it("breaks down by type and confidence", () => {
    const s = summarize([
      { type: "true_false_not_given", marksAwarded: 1, maxMarks: 1, correct: true, confidence: 3 },
      { type: "true_false_not_given", marksAwarded: 0, maxMarks: 1, correct: false, confidence: 3 },
      { type: "multiple_choice", marksAwarded: 1, maxMarks: 2, correct: false, confidence: 1 },
      { type: "multiple_choice", marksAwarded: 1, maxMarks: 1, correct: true, confidence: null },
    ]);
    expect(s.byType).toEqual([
      { type: "true_false_not_given", marks: 1, max: 2 },
      { type: "multiple_choice", marks: 2, max: 3 },
    ]);
    expect(s.byConfidence).toEqual([
      { confidence: 3, correct: 1, total: 2 },
      { confidence: 2, correct: 0, total: 0 },
      { confidence: 1, correct: 0, total: 1 },
    ]);
    expect(s.sureButWrong).toBe(1);
  });

  it("formats durations", () => {
    expect(formatDuration(65_400)).toBe("1:05");
    expect(formatDuration(0)).toBe("0:00");
  });
});
