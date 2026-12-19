import { describe, expect, it } from "vitest";
import { QuestionGroupSchema } from "../content/schema";
import { gradeItem } from "../practice/grading";
import { answerKeyProblems, answerKeyToGroups, choiceKeys, emptyKeyRow, type KeyRow } from "./answer-key";

const row = (r: Partial<KeyRow>): KeyRow => ({ ...emptyKeyRow(), ...r });

describe("answer key for a file passage (feature 35)", () => {
  it("lists choice keys as letters or roman numerals", () => {
    expect(choiceKeys("letters", 4)).toEqual(["A", "B", "C", "D"]);
    expect(choiceKeys("roman", 3)).toEqual(["i", "ii", "iii"]);
  });

  it("reports missing and invalid answers by question number", () => {
    expect(answerKeyProblems([])).toEqual(["Add at least one question."]);
    const p = answerKeyProblems([
      row({ kind: "tfng", answer: "maybe" }),
      row({ kind: "choice", answer: "E", choices: 4 }),
      row({ kind: "words", answer: "" }),
      row({ kind: "ynng", answer: "ng" }),
    ]);
    expect(p).toEqual([
      "Question 1: the answer must be TRUE, FALSE or NOT GIVEN.",
      "Question 2: the answer must be one of A–D.",
      "Question 3: add the answer.",
    ]);
  });

  it("builds valid groups numbered 1..N, grouping neighbours of the same kind", () => {
    const groups = answerKeyToGroups([
      row({ kind: "tfng", answer: "t" }),
      row({ kind: "tfng", answer: "not given" }),
      row({ kind: "choice", answer: "b", choices: 5 }),
      row({ kind: "choice", answer: "iv", style: "roman", choices: 8 }),
      row({ kind: "words", answer: "solar power / solar energy", maxWords: 2 }),
    ]);
    for (const g of groups) expect(() => QuestionGroupSchema.parse(g)).not.toThrow();
    expect(groups.map((g) => g.type)).toEqual(["true_false_not_given", "multiple_choice", "multiple_choice", "short_answer"]);
    expect(groups.flatMap((g) => g.items.map((i) => i.number))).toEqual([1, 2, 3, 4, 5]);
    const [tf, letters, roman, words] = groups;
    expect(tf.items.map((i) => ("answer" in i ? i.answer : null))).toEqual(["TRUE", "NOT_GIVEN"]);
    expect(letters.items[0]).toMatchObject({ answer: ["B"], options: [{ key: "A", text: "A" }, { key: "B", text: "B" }, {}, {}, {}] });
    expect(roman.items[0]).toMatchObject({ answer: ["IV"] });
    // A student's "iv" is graded right.
    expect(gradeItem(roman, roman.items[0], ["iv"]).correct).toBe(true);
    expect(words).toMatchObject({ wordLimit: { maxWords: 2 }, items: [{ acceptedAnswers: ["solar power", "solar energy"] }] });
  });
});
