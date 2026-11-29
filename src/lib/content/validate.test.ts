import { describe, expect, it } from "vitest";
import { SEED_PASSAGES } from "@/content/seed";
import { beesInTheCity } from "@/content/seed/bees-in-the-city";
import { nightTrains } from "@/content/seed/night-trains";
import { QUESTION_TYPES, type Passage } from "./schema";
import { validatePassage } from "./validate";

/** Deep copy so each test can break one thing. */
const clone = (p: Passage): Passage => structuredClone(p);

describe("seed passages", () => {
  it.each(SEED_PASSAGES.map((p) => [p.slug, p] as const))("%s passes all content checks", (_slug, passage) => {
    expect(validatePassage(passage)).toEqual([]);
  });

  it("together cover all 14 question types", () => {
    const covered = new Set(SEED_PASSAGES.flatMap((p) => p.questionGroups.map((g) => g.type)));
    expect([...covered].sort()).toEqual([...QUESTION_TYPES].sort());
  });

  it("have unique slugs", () => {
    const slugs = SEED_PASSAGES.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});

describe("validatePassage catches broken content", () => {
  it("evidence quote that is not in the paragraph", () => {
    const p = clone(beesInTheCity);
    p.questionGroups[0].items[0].evidence[0].quote = "Bees are always solitary.";
    expect(validatePassage(p).join()).toMatch(/evidence quote not found/);
  });

  it("gap in question numbering", () => {
    const p = clone(beesInTheCity);
    p.questionGroups[1].items[0].number = 6;
    expect(validatePassage(p).join()).toMatch(/Expected question 5, found 6/);
  });

  it("NOT_GIVEN answer that still has evidence", () => {
    const p = clone(beesInTheCity);
    p.questionGroups[0].items[2].evidence = [{ paragraph: "A", quote: "Most wild bees are solitary." }];
    expect(validatePassage(p).join()).toMatch(/NOT_GIVEN answers must not have evidence/);
  });

  it("TRUE/FALSE answer with no evidence", () => {
    const p = clone(beesInTheCity);
    p.questionGroups[0].items[0].evidence = [];
    expect(validatePassage(p).join()).toMatch(/missing evidence/);
  });

  it("completion answer that is not in the passage", () => {
    const p = clone(beesInTheCity);
    const group = p.questionGroups[2];
    if (group.type !== "sentence_completion") throw new Error("fixture changed");
    group.items[0].acceptedAnswers = ["sugar"];
    expect(validatePassage(p).join()).toMatch(/does not appear in the passage/);
  });

  it("completion answer that breaks the word limit", () => {
    const p = clone(beesInTheCity);
    const group = p.questionGroups[2];
    if (group.type !== "sentence_completion") throw new Error("fixture changed");
    group.items[0].acceptedAnswers = ["little nectar"];
    expect(validatePassage(p).join()).toMatch(/breaks the word limit/);
  });

  it("multiple-choice answer that is not an option", () => {
    const p = clone(nightTrains);
    const group = p.questionGroups[3];
    if (group.type !== "multiple_choice") throw new Error("fixture changed");
    group.items[0].answer = ["A", "Z"];
    expect(validatePassage(p).join()).toMatch(/answer Z is not an option/);
  });

  it("the same heading used for two paragraphs", () => {
    const p = clone(beesInTheCity);
    const group = p.questionGroups[1];
    if (group.type !== "matching_headings") throw new Error("fixture changed");
    group.items[1].answer = group.items[0].answer;
    expect(validatePassage(p).join()).toMatch(/the same answer is used twice/);
  });

  it("a question without a gap in the template", () => {
    const p = clone(nightTrains);
    const group = p.questionGroups[1];
    if (group.type !== "summary_completion") throw new Error("fixture changed");
    group.text = group.text.replace("{{8}}", "hotel");
    expect(validatePassage(p).join()).toMatch(/gap \{\{8\}\} appears 0 times/);
  });

  it("word-bank answer that is not in the bank", () => {
    const p = clone(nightTrains);
    const group = p.questionGroups[1];
    if (group.type !== "summary_completion") throw new Error("fixture changed");
    group.items[0].acceptedAnswers = ["Z"];
    expect(validatePassage(p).join()).toMatch(/must be one word-bank key/);
  });
});
