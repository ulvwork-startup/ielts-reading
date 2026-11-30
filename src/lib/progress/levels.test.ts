import { describe, expect, it } from "vitest";
import {
  advanceLevel,
  buildSkillMap,
  levelStatus,
  masteryThreshold,
  nextLevel,
  startingLevel,
  TOP_LEVEL,
  type LevelMark,
} from "./levels";

const marks = (band: number, right: number, wrong: number): LevelMark[] => [
  ...Array.from({ length: wrong }, () => ({ band, awarded: 0, marks: 1 })),
  ...Array.from({ length: right }, () => ({ band, awarded: 1, marks: 1 })),
];

describe("level path", () => {
  it("needs 80% below Band 7 and 85% from Band 7", () => {
    expect(masteryThreshold(6.5)).toBe(0.8);
    expect(masteryThreshold(7)).toBe(0.85);
  });

  it("starts the path at the placement band, within the bank's levels", () => {
    expect(startingLevel(3.5)).toBe(4);
    expect(startingLevel(6.5)).toBe(6.5);
    expect(startingLevel(9)).toBe(8.5);
  });

  it("goes 8.5 → Band 9 at the top", () => {
    expect(nextLevel(6)).toBe(6.5);
    expect(nextLevel(8.5)).toBe(TOP_LEVEL);
  });

  it("needs enough answers before a level can be passed", () => {
    const s = levelStatus(5, marks(5, 8, 0));
    expect(s.accuracy).toBe(1);
    expect(s.needMore).toBe(4);
    expect(s.mastered).toBe(false);
  });

  it("passes at the threshold and not below it", () => {
    expect(levelStatus(5, marks(5, 16, 4)).mastered).toBe(true); // 80%
    expect(levelStatus(5, marks(5, 15, 5)).mastered).toBe(false); // 75%
    expect(levelStatus(7, marks(7, 16, 4)).mastered).toBe(false); // 80% < 85%
    expect(levelStatus(7, marks(7, 17, 3)).mastered).toBe(true);
  });

  it("only counts recent answers on passages of that band", () => {
    // Old mistakes fall out of the 20-mark window; other bands never count.
    const history = [...marks(5, 0, 10), ...marks(6, 0, 30), ...marks(5, 20, 0)];
    const s = levelStatus(5, history);
    expect(s.counted).toBe(20);
    expect(s.accuracy).toBe(1);
  });

  it("moves up one level at a time, and only when the level is mastered", () => {
    expect(advanceLevel(5, marks(5, 20, 0))).toBe(5.5);
    // Never skips: mastery at the next level must be shown after reaching it.
    expect(advanceLevel(5, [...marks(5, 20, 0), ...marks(5.5, 20, 0)])).toBe(5.5);
    expect(advanceLevel(5, marks(5, 10, 10))).toBe(5);
    expect(advanceLevel(8.5, marks(8.5, 20, 0))).toBe(TOP_LEVEL);
    expect(advanceLevel(TOP_LEVEL, [])).toBe(TOP_LEVEL);
  });
});

describe("skill map", () => {
  it("finds the weakest type and sub-skill with enough evidence", () => {
    const map = buildSkillMap([
      { skill: "matching_headings", mastery: 0.3, attemptsCount: 5 },
      { skill: "true_false_not_given", mastery: 0.9, attemptsCount: 8 },
      { skill: "short_answer", mastery: 0.1, attemptsCount: 1 }, // too few answers
      { skill: "skill:inference", mastery: 0.4, attemptsCount: 6 },
      { skill: "skill:detail", mastery: 0.7, attemptsCount: 10 },
    ]);
    expect(map.types).toHaveLength(14);
    expect(map.skills).toHaveLength(7);
    expect(map.weakestType?.key).toBe("matching_headings");
    expect(map.weakestSkill?.key).toBe("inference");
    expect(map.types.find((t) => t.key === "note_completion")?.mastery).toBeNull();
  });

  it("has no weakest area without data", () => {
    const map = buildSkillMap([]);
    expect(map.weakestType).toBeNull();
    expect(map.weakestSkill).toBeNull();
  });
});
