import { describe, expect, it } from "vitest";
import { SEED_PASSAGES } from "@/content/seed";
import { itemMarks, PassageSchema, QUESTION_TYPE_LABELS, QUESTION_TYPES, QuestionGroupSchema } from "./schema";

const ev = [{ paragraph: "A", quote: "some quote" }];

describe("QuestionGroupSchema", () => {
  it("defines 14 IELTS question types, each with a label", () => {
    expect(QUESTION_TYPES).toHaveLength(14);
    for (const t of QUESTION_TYPES) expect(QUESTION_TYPE_LABELS[t]).toBeTruthy();
  });

  it("accepts a valid True/False/Not Given group", () => {
    const result = QuestionGroupSchema.safeParse({
      type: "true_false_not_given",
      instructions: "Do the statements agree?",
      items: [{ number: 1, skill: "detail", statement: "Bees sting.", answer: "FALSE", evidence: ev }],
    });
    expect(result.success).toBe(true);
  });

  it("rejects an answer outside TRUE/FALSE/NOT_GIVEN", () => {
    const result = QuestionGroupSchema.safeParse({
      type: "true_false_not_given",
      instructions: "x",
      items: [{ number: 1, skill: "detail", statement: "s", answer: "MAYBE", evidence: ev }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown question type", () => {
    expect(QuestionGroupSchema.safeParse({ type: "essay", instructions: "x", items: [] }).success).toBe(false);
  });

  it("rejects a completion item without accepted answers", () => {
    const result = QuestionGroupSchema.safeParse({
      type: "sentence_completion",
      instructions: "x",
      wordLimit: { maxWords: 1, allowNumber: false },
      items: [{ number: 1, skill: "detail", sentence: "a {{1}}", acceptedAnswers: [], evidence: ev }],
    });
    expect(result.success).toBe(false);
  });

  it("counts a 'choose TWO' multiple-choice item as two marks", () => {
    const group = QuestionGroupSchema.parse({
      type: "multiple_choice",
      instructions: "Choose TWO letters",
      selectCount: 2,
      items: [
        {
          number: 12,
          skill: "detail",
          question: "q",
          options: [
            { key: "A", text: "a" },
            { key: "B", text: "b" },
            { key: "C", text: "c" },
          ],
          answer: ["A", "C"],
          evidence: ev,
        },
      ],
    });
    expect(itemMarks(group.items[0])).toBe(2);
  });
});

describe("PassageSchema", () => {
  it("parses every seed passage", () => {
    for (const p of SEED_PASSAGES) expect(PassageSchema.safeParse(p).success, p.slug).toBe(true);
  });

  it("rejects difficulty that is not a half band", () => {
    expect(PassageSchema.safeParse({ ...SEED_PASSAGES[0], difficulty: 6.3 }).success).toBe(false);
  });
});
