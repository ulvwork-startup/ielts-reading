import { describe, expect, it } from "vitest";
import { nightTrains } from "@/content/seed/night-trains";
import type { Passage } from "./schema";
import { checkStandards, contentOverlap, longestSharedRun, maxCopiedRun, standardsWarnings } from "./standards";

const base = (): Passage => structuredClone(nightTrains);

/** A small passage with one group, for targeted checks. */
function passage(band: number, groups: Passage["questionGroups"]): Passage {
  return {
    slug: "test",
    title: "Test",
    track: "academic",
    difficulty: band,
    topic: "test",
    source: "original",
    paragraphs: [
      { label: "A", text: "The first bridge was built of wood in 1820. Engineers later replaced it with iron." },
      { label: "B", text: "Traffic grew quickly, and the city added a second crossing near the harbour." },
      { label: "C", text: "Today the old bridge carries only cyclists and walkers." },
      { label: "D", text: "Repairs are paid for by a small toll." },
      { label: "E", text: "Many visitors photograph the bridge at sunset." },
    ],
    questionGroups: groups,
  };
}

describe("IELTS format standards", () => {
  it("accepts the hand-written seed passage", () => {
    expect(checkStandards(base())).toEqual([]);
  });

  it("flags items that do not follow text order in ordered types", () => {
    const p = passage(6, [
      {
        type: "true_false_not_given",
        instructions: "Do the following statements agree with the information given in the passage?",
        items: [
          { number: 1, skill: "detail", statement: "Bikes and pedestrians use the original crossing now.", answer: "TRUE", evidence: [{ paragraph: "C", quote: "carries only cyclists and walkers" }] },
          { number: 2, skill: "detail", statement: "Timber was the material of the earliest bridge.", answer: "TRUE", evidence: [{ paragraph: "A", quote: "built of wood" }] },
        ],
      },
    ]);
    expect(checkStandards(p)).toEqual([expect.stringContaining("Q2 (true_false_not_given): answer comes before Q1")]);
  });

  it("does not require text order in matching information", () => {
    const p = passage(6, [
      {
        type: "matching_information",
        instructions: "Which paragraph contains the following information?",
        allowReuse: false,
        items: [
          { number: 1, skill: "scanning", statement: "how upkeep is funded", answer: "D", evidence: [{ paragraph: "D", quote: "paid for by a small toll" }] },
          { number: 2, skill: "scanning", statement: "the material of the earliest structure", answer: "A", evidence: [{ paragraph: "A", quote: "built of wood" }] },
        ],
      },
    ]);
    expect(checkStandards(p)).toEqual([]);
  });

  it("limits copied runs by band and catches copied stems", () => {
    expect(maxCopiedRun(4)).toBeGreaterThan(maxCopiedRun(5.5));
    expect(maxCopiedRun(5.5)).toBeGreaterThan(maxCopiedRun(7));
    const copied = (band: number) =>
      passage(band, [
        {
          type: "short_answer",
          instructions: "Answer the questions below.",
          wordLimit: { maxWords: 2, allowNumber: false },
          items: [
            { number: 1, skill: "detail", question: "Today the old bridge carries whom?", acceptedAnswers: ["cyclists"], evidence: [{ paragraph: "C", quote: "Today the old bridge carries only cyclists and walkers." }] },
          ],
        },
      ]);
    expect(checkStandards(copied(7)).join()).toContain("stem copies");
    expect(checkStandards(copied(4)).join()).not.toContain("stem copies");
  });

  it("requires paraphrased judgement statements from band 6", () => {
    const group = (statement: string): Passage["questionGroups"] => [
      {
        type: "true_false_not_given",
        instructions: "Do the following statements agree with the information given in the passage?",
        items: [{ number: 1, skill: "detail", statement, answer: "TRUE", evidence: [{ paragraph: "D", quote: "Repairs are paid for by a small toll." }] }],
      },
    ];
    expect(checkStandards(passage(6.5, group("Repairs paid for by toll."))).join()).toContain("repeats too many words");
    expect(checkStandards(passage(6.5, group("Drivers fund the upkeep through a modest charge."))).join()).toBe("");
    expect(checkStandards(passage(5, group("Repairs paid for by toll."))).join()).toBe("");
  });

  it("checks that 'more than once' wording matches reuse", () => {
    const g = (allowReuse: boolean, instructions: string): Passage["questionGroups"] => [
      { type: "matching_information", instructions, allowReuse, items: [{ number: 1, skill: "scanning", statement: "how upkeep is funded", answer: "D", evidence: [{ paragraph: "D", quote: "paid for by a small toll" }] }] },
    ];
    expect(checkStandards(passage(6, g(true, "Which paragraph contains the following information?"))).join()).toContain("more than once");
    expect(checkStandards(passage(6, g(false, "Which paragraph? You may use any letter more than once."))).join()).toContain("reuse is off");
    expect(checkStandards(passage(6, g(true, "Which paragraph? You may use any letter more than once."))).join()).toBe("");
  });

  it("warns (never fails) when a summary-type task spreads over the whole text", () => {
    const p = passage(6, [
      {
        type: "note_completion",
        instructions: "Complete the notes below. Choose ONE WORD ONLY from the passage for each answer.",
        wordLimit: { maxWords: 1, allowNumber: false },
        text: "Material at first: {{1}}\nCosts covered by a {{2}}",
        items: [
          { number: 1, skill: "detail", acceptedAnswers: ["wood"], evidence: [{ paragraph: "A", quote: "built of wood" }] },
          { number: 2, skill: "detail", acceptedAnswers: ["toll"], evidence: [{ paragraph: "D", quote: "paid for by a small toll" }] },
        ],
      },
    ]);
    expect(checkStandards(p)).toEqual([]);
    expect(standardsWarnings(p)).toEqual([expect.stringContaining("one part of the text")]);
  });

  it("measures shared runs and overlap", () => {
    expect(longestSharedRun("the cat sat on the mat", "a cat sat on the floor")).toBe(4);
    expect(contentOverlap("Bridges cost money", "the bridge was cheap")).toBeCloseTo(1 / 3);
  });
});
