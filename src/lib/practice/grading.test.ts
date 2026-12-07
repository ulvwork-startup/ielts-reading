import { describe, expect, it } from "vitest";
import { SEED_PASSAGES } from "@/content/seed";
import { beesInTheCity } from "@/content/seed/bees-in-the-city";
import { nightTrains } from "@/content/seed/night-trains";
import { whyForgettingHelps } from "@/content/seed/why-forgetting-helps";
import type { QuestionGroup } from "../content/schema";
import { answerKey, describeCorrectAnswer, gradeItem, gradePassage, textAnswerMatches } from "./grading";

const groupOf = (type: QuestionGroup["type"]) => {
  for (const p of SEED_PASSAGES) {
    const g = p.questionGroups.find((x) => x.type === type);
    if (g) return g;
  }
  throw new Error(`no seed group of type ${type}`);
};

describe("answer key", () => {
  it.each(SEED_PASSAGES.map((p) => [p.slug, p] as const))("%s: the answer key scores full marks", (_s, passage) => {
    const { score, maxScore, results } = gradePassage(passage, answerKey(passage));
    expect(score).toBe(maxScore);
    expect(results.every((r) => r.correct)).toBe(true);
  });

  it("empty responses score zero and count multi-mark items", () => {
    const { score, maxScore } = gradePassage(nightTrains, {});
    expect(score).toBe(0);
    expect(maxScore).toBe(14);
  });
});

describe("gradeItem per question type", () => {
  it("TFNG: exact judgement only, case-insensitive", () => {
    const g = groupOf("true_false_not_given");
    const item = g.items[2]; // NOT_GIVEN
    expect(gradeItem(g, item, "not_given").correct).toBe(true);
    expect(gradeItem(g, item, "FALSE").correct).toBe(false);
    expect(gradeItem(g, item, undefined).correct).toBe(false);
  });

  it("YNNG", () => {
    const g = groupOf("yes_no_not_given");
    expect(gradeItem(g, g.items[1], "NO").correct).toBe(true);
    expect(gradeItem(g, g.items[1], "YES").correct).toBe(false);
  });

  it("multiple choice (choose TWO): one mark per correct letter, order irrelevant", () => {
    const g = groupOf("multiple_choice");
    const item = nightTrains.questionGroups[3].items[0];
    const group = nightTrains.questionGroups[3];
    expect(g.type).toBe("multiple_choice");
    expect(gradeItem(group, item, ["B", "A"])).toEqual({ marksAwarded: 2, maxMarks: 2, correct: true });
    expect(gradeItem(group, item, ["A", "C"])).toEqual({ marksAwarded: 1, maxMarks: 2, correct: false });
    // More letters than asked scores nothing.
    expect(gradeItem(group, item, ["A", "B", "C"]).marksAwarded).toBe(0);
  });

  it("multiple choice (single)", () => {
    const group = nightTrains.questionGroups[4];
    expect(gradeItem(group, group.items[0], ["C"]).correct).toBe(true);
    expect(gradeItem(group, group.items[0], "C").correct).toBe(true);
    expect(gradeItem(group, group.items[0], ["D"]).correct).toBe(false);
  });

  it("matching information / headings / features / endings", () => {
    const info = groupOf("matching_information");
    expect(gradeItem(info, info.items[0], "D").correct).toBe(true);
    expect(gradeItem(info, info.items[0], "d").correct).toBe(true);
    const headings = groupOf("matching_headings");
    expect(gradeItem(headings, headings.items[0], "iii").correct).toBe(true);
    expect(gradeItem(headings, headings.items[0], "ii").correct).toBe(false);
    const features = groupOf("matching_features");
    expect(gradeItem(features, features.items[0], "D").correct).toBe(true);
    const endings = groupOf("matching_sentence_endings");
    expect(gradeItem(endings, endings.items[0], "A").correct).toBe(true);
    expect(gradeItem(endings, endings.items[0], "D").correct).toBe(false);
  });

  it("summary with a word bank compares keys", () => {
    const g = groupOf("summary_completion");
    expect(gradeItem(g, g.items[0], "A").correct).toBe(true);
    expect(gradeItem(g, g.items[0], "discussed").correct).toBe(false);
  });

  it("typed completion answers: case, spaces and alternatives", () => {
    const sentence = groupOf("sentence_completion");
    expect(gradeItem(sentence, sentence.items[0], "  Nectar ").correct).toBe(true);
    const diagram = groupOf("diagram_label_completion");
    expect(gradeItem(diagram, diagram.items[2], "meter").correct).toBe(true);
    const short = groupOf("short_answer");
    expect(gradeItem(short, short.items[0], "20000").correct).toBe(true);
    expect(gradeItem(short, short.items[0], "20 000").correct).toBe(true);
    expect(gradeItem(short, short.items[1], "wildflowers").correct).toBe(true);
  });

  it("typed answers over the word limit are wrong even if they contain the answer", () => {
    const sentence = groupOf("sentence_completion"); // ONE WORD ONLY
    expect(gradeItem(sentence, sentence.items[0], "little nectar").correct).toBe(false);
  });

  it("note, table and flow-chart completion", () => {
    for (const type of ["note_completion", "table_completion", "flow_chart_completion"] as const) {
      const g = groupOf(type);
      const item = g.items[0];
      if (!("acceptedAnswers" in item)) throw new Error("fixture");
      expect(gradeItem(g, item, item.acceptedAnswers[0]).correct, type).toBe(true);
      expect(gradeItem(g, item, "banana").correct, type).toBe(false);
    }
  });
});

describe("textAnswerMatches", () => {
  it("rejects blanks", () => {
    expect(textAnswerMatches("   ", ["x"])).toBe(false);
  });

  it("accepts numbers as figures or words (official IELTS rule)", () => {
    const limit = { maxWords: 3, allowNumber: true };
    expect(textAnswerMatches("seven", ["7"], limit)).toBe(true);
    expect(textAnswerMatches("7", ["seven"], limit)).toBe(true);
    expect(textAnswerMatches("twelve weeks", ["12 weeks"], limit)).toBe(true);
    expect(textAnswerMatches("eight", ["7"], limit)).toBe(false);
    // The word limit is checked on what the learner typed.
    expect(textAnswerMatches("2 weeks", ["two weeks"], { maxWords: 2, allowNumber: false })).toBe(false);
  });
});

describe("describeCorrectAnswer", () => {
  it("formats answers for display", () => {
    const tfng = beesInTheCity.questionGroups[0];
    expect(describeCorrectAnswer(tfng, tfng.items[2])).toBe("NOT GIVEN");
    const headings = beesInTheCity.questionGroups[1];
    expect(describeCorrectAnswer(headings, headings.items[0])).toBe("iii: Doubts about a popular trend");
    const info = nightTrains.questionGroups[0];
    expect(describeCorrectAnswer(info, info.items[0])).toBe("Paragraph D");
    const mc = nightTrains.questionGroups[3];
    expect(describeCorrectAnswer(mc, mc.items[0])).toBe("A, B");
    const bank = nightTrains.questionGroups[1];
    expect(describeCorrectAnswer(bank, bank.items[0])).toBe("A: discussed");
    const notes = whyForgettingHelps.questionGroups[3];
    expect(describeCorrectAnswer(notes, notes.items[0])).toBe("feedback");
  });
});
