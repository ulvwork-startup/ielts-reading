import { describe, expect, it } from "vitest";
import { beesInTheCity } from "@/content/seed/bees-in-the-city";
import { nightTrains } from "@/content/seed/night-trains";
import { QUESTION_TYPES } from "../content/schema";
import { classifyError, editDistance, TYPE_TIPS } from "./errors";
import { updateMastery } from "./mastery";

const tfng = beesInTheCity.questionGroups[0];
const sentence = beesInTheCity.questionGroups[2];

describe("classifyError", () => {
  it("blank answer → time", () => {
    expect(classifyError(tfng, tfng.items[0], null)).toBe("time");
  });

  it("NOT GIVEN confusion → strategy", () => {
    expect(classifyError(tfng, tfng.items[2], "FALSE")).toBe("strategy"); // correct is NOT_GIVEN
    expect(classifyError(tfng, tfng.items[1], "NOT_GIVEN")).toBe("strategy"); // correct is FALSE
  });

  it("TRUE/FALSE swap → paraphrase", () => {
    expect(classifyError(tfng, tfng.items[0], "FALSE")).toBe("paraphrase");
  });

  it("right word but over the limit, or a spelling slip → attention", () => {
    expect(classifyError(sentence, sentence.items[0], "little nectar")).toBe("attention");
    expect(classifyError(sentence, sentence.items[0], "nektar")).toBe("attention");
  });

  it("unrelated typed word → vocabulary", () => {
    expect(classifyError(sentence, sentence.items[0], "water")).toBe("vocabulary");
  });

  it("word-bank summaries are not treated as typed answers", () => {
    const bank = nightTrains.questionGroups[1];
    expect(classifyError(bank, bank.items[0], "B")).toBe("unknown");
  });
});

describe("TYPE_TIPS", () => {
  it("has a tip for every question type", () => {
    for (const t of QUESTION_TYPES) expect(TYPE_TIPS[t].length).toBeGreaterThan(20);
  });
});

describe("editDistance", () => {
  it("counts single edits", () => {
    expect(editDistance("nectar", "nektar")).toBe(1);
    expect(editDistance("", "abc")).toBe(3);
    expect(editDistance("same", "same")).toBe(0);
  });
});

describe("updateMastery", () => {
  it("first attempt sets mastery to the score", () => {
    expect(updateMastery(0, 0, 1)).toBe(1);
    expect(updateMastery(0, 0, 0)).toBe(0);
  });

  it("averages early attempts", () => {
    expect(updateMastery(1, 1, 0)).toBeCloseTo(0.5);
  });

  it("weights recent attempts at least 25% later on", () => {
    expect(updateMastery(0.4, 20, 1)).toBeCloseTo(0.4 + 0.25 * 0.6);
  });

  it("stays within 0..1", () => {
    const m = [1, 1, 0, 1, 0, 0, 1].reduce((acc, s, i) => updateMastery(acc, i, s), 0);
    expect(m).toBeGreaterThanOrEqual(0);
    expect(m).toBeLessThanOrEqual(1);
  });
});
