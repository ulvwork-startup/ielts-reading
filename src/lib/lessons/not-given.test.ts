import { describe, expect, it } from "vitest";
import { judgementFeedback, missingJustifications } from "./not-given";

describe("missingJustifications", () => {
  it("requires a justification only for NOT GIVEN answers in judgement types", () => {
    const responses = { 1: "NOT_GIVEN", 2: "TRUE", 3: "NOT_GIVEN" };
    expect(missingJustifications("true_false_not_given", responses, { 3: "The text never mentions prices." }, [1, 2, 3])).toEqual([1]);
    expect(missingJustifications("true_false_not_given", responses, { 1: "too short" }, [1])).toEqual([1]);
    expect(missingJustifications("multiple_choice", responses, {}, [1, 2, 3])).toEqual([]);
  });
});

describe("judgementFeedback", () => {
  it("explains each NOT GIVEN confusion", () => {
    expect(judgementFeedback("true_false_not_given", "NOT_GIVEN", "FALSE")).toMatch(/contradicts it/);
    expect(judgementFeedback("true_false_not_given", "NOT_GIVEN", "TRUE")).toMatch(/paraphrase/);
    expect(judgementFeedback("true_false_not_given", "FALSE", "NOT_GIVEN")).toMatch(/FALSE needs a sentence that says the opposite/);
    expect(judgementFeedback("true_false_not_given", "TRUE", "NOT_GIVEN")).toMatch(/own knowledge/);
    expect(judgementFeedback("yes_no_not_given", "NOT_GIVEN", "NO")).toMatch(/answer is NO, not NOT GIVEN/);
  });

  it("confirms correct answers with the reason", () => {
    expect(judgementFeedback("true_false_not_given", "NOT_GIVEN", "NOT_GIVEN")).toMatch(/^Right/);
    expect(judgementFeedback("yes_no_not_given", "YES", "YES")).toMatch(/writer's view/);
  });

  it("handles swaps and blanks", () => {
    expect(judgementFeedback("true_false_not_given", "TRUE", "FALSE")).toMatch(/swapped/);
    expect(judgementFeedback("true_false_not_given", null, "TRUE")).toMatch(/No answer/);
  });
});
