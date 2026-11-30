import { describe, expect, it } from "vitest";
import { QUESTION_TYPES, type QuestionType } from "../content/schema";
import { CORE_LESSONS, LESSON_ORDER, LESSONS, PASS_THRESHOLD } from "./content";
import { advance, mixedUnlocked, newProgress, pickLessonGroups, planMixedRounds, type GroupRef } from "./progress";

describe("lesson content", () => {
  it("has a lesson for every question type, in a defined order", () => {
    expect(Object.keys(LESSONS).sort()).toEqual([...QUESTION_TYPES].sort());
    expect([...LESSON_ORDER].sort()).toEqual([...QUESTION_TYPES].sort());
    for (const t of QUESTION_TYPES) {
      expect(LESSONS[t].steps.length).toBeGreaterThanOrEqual(3);
      expect(LESSONS[t].traps.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("core lessons are the first six", () => {
    expect(CORE_LESSONS).toHaveLength(6);
    expect(CORE_LESSONS[0]).toBe("true_false_not_given");
  });
});

describe("advance", () => {
  const p = newProgress("true_false_not_given");

  it("moves example → guided → independent", () => {
    const a = advance(p, { kind: "example_done" });
    expect(a.stage).toBe("guided");
    expect(advance(a, { kind: "guided_done" }).stage).toBe("independent");
  });

  it("passes at the threshold and records the best score", () => {
    const ind = { ...p, stage: "independent" as const };
    const fail = advance(ind, { kind: "independent_result", score: PASS_THRESHOLD - 0.01 });
    expect(fail).toMatchObject({ stage: "independent", attempts: 1 });
    const pass = advance(fail, { kind: "independent_result", score: PASS_THRESHOLD });
    expect(pass).toMatchObject({ stage: "passed", attempts: 2, bestScore: PASS_THRESHOLD });
  });

  it("never moves backwards", () => {
    const passed = { ...p, stage: "passed" as const, bestScore: 1, attempts: 1 };
    expect(advance(passed, { kind: "example_done" }).stage).toBe("passed");
    expect(advance(passed, { kind: "independent_result", score: 0 })).toMatchObject({ stage: "passed", bestScore: 1 });
  });
});

describe("mixedUnlocked", () => {
  it("needs every core lesson passed", () => {
    const all = CORE_LESSONS.map((t) => ({ ...newProgress(t), stage: "passed" as const }));
    expect(mixedUnlocked(all)).toBe(true);
    expect(mixedUnlocked(all.slice(1))).toBe(false);
    expect(mixedUnlocked([])).toBe(false);
  });
});

const g = (slug: string, type: QuestionType, difficulty: number, groupIndex = 0): GroupRef => ({ slug, type, difficulty, groupIndex });

describe("pickLessonGroups", () => {
  const groups = [g("c", "short_answer", 6), g("a", "short_answer", 4), g("b", "short_answer", 5), g("d", "short_answer", 7)];

  it("uses the easiest group as the worked example and two others for practice", () => {
    const pick = pickLessonGroups(groups, 0)!;
    expect(pick.example.slug).toBe("a");
    expect(new Set([pick.example.slug, pick.guided.slug, pick.independent.slug]).size).toBe(3);
  });

  it("rotates practice groups on retries", () => {
    expect(pickLessonGroups(groups, 1)!.guided.slug).not.toBe(pickLessonGroups(groups, 0)!.guided.slug);
  });

  it("returns null without material", () => {
    expect(pickLessonGroups([], 0)).toBeNull();
  });
});

describe("planMixedRounds", () => {
  const types: QuestionType[] = ["true_false_not_given", "multiple_choice", "matching_headings"];
  const candidates = types.flatMap((t, i) => [0, 1, 2, 3].map((k) => g(`${t}-${k}`, t, 4 + i)));

  it("never repeats a type in consecutive rounds and only uses passed types", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const plan = planMixedRounds(candidates, ["true_false_not_given", "multiple_choice"], new Map(), 6, seed);
      expect(plan).toHaveLength(6);
      for (let i = 1; i < plan.length; i++) expect(plan[i].type).not.toBe(plan[i - 1].type);
      expect(plan.every((p) => p.type !== "matching_headings")).toBe(true);
      expect(new Set(plan.map((p) => p.slug)).size).toBe(6);
    }
  });

  it("chooses weaker types more often", () => {
    const mastery = new Map([
      ["true_false_not_given", 1],
      ["multiple_choice", 0],
      ["matching_headings", 1],
    ]);
    let weak = 0;
    let total = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const plan = planMixedRounds(candidates, types, mastery, 3, seed);
      weak += plan.filter((p) => p.type === "multiple_choice").length;
      total += plan.length;
    }
    expect(weak / total).toBeGreaterThan(0.4); // 1/3 if unweighted
  });

  it("is reproducible for a seed", () => {
    expect(planMixedRounds(candidates, types, new Map(), 4, 7)).toEqual(planMixedRounds(candidates, types, new Map(), 4, 7));
  });
});
