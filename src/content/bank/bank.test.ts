import { describe, expect, it } from "vitest";
import { QUESTION_TYPES } from "@/lib/content/schema";
import { validatePassage } from "@/lib/content/validate";
import { loadBank } from ".";

const bank = loadBank();

describe("generated bank (src/content/bank)", () => {
  it("has the 60 planned Academic passages", () => {
    expect(bank).toHaveLength(60);
    expect(new Set(bank.map((b) => b.passage.slug)).size).toBe(60);
    expect(bank.every((b) => b.passage.track === "academic" && b.passage.source === "ai_generated")).toBe(true);
  });

  it.each(bank.map((b) => [b.passage.slug, b] as const))("%s passes every content check", (_slug, entry) => {
    expect(validatePassage(entry.passage)).toEqual([]);
    expect(entry.generation?.verification.length).toBeGreaterThan(0);
  });

  it("covers every level from 4.0 to 8.5 and all 14 question types among published passages", () => {
    const live = bank.filter((b) => b.status === "approved");
    expect(new Set(live.map((b) => b.passage.difficulty)).size).toBe(10);
    expect(new Set(live.flatMap((b) => b.passage.questionGroups.map((g) => g.type))).size).toBe(QUESTION_TYPES.length);
  });
});
