import { describe, expect, it } from "vitest";
import { QUESTION_TYPES, type QuestionType } from "../content/schema";
import { mulberry32 } from "../lessons/progress";
import { PLACEMENT_RULES, placementOutcome, selectNextGroup, shouldStop, type CandidateGroup, type StepRecord } from "./cat";
import { bandToTheta, estimateAbility, pCorrect, priorDifficulty, thetaToBand, type Observation } from "./irt";

/** A synthetic bank like the real one: 10 bands × 6 passages × 3 groups of 4 items. */
function syntheticBank(): CandidateGroup[] {
  const groups: CandidateGroup[] = [];
  let t = 0;
  for (let band = 4; band <= 8.5; band += 0.5)
    for (let p = 0; p < 6; p++)
      for (let g = 0; g < 3; g++) {
        const type = QUESTION_TYPES[t++ % QUESTION_TYPES.length] as QuestionType;
        groups.push({
          slug: `b${band}-p${p}`,
          groupIndex: g,
          type,
          difficulty: band,
          items: Array.from({ length: 4 }, () => ({ b: priorDifficulty(band, type, "detail"), marks: 1 })),
        });
      }
  return groups;
}

describe("selectNextGroup", () => {
  const bank = syntheticBank();

  it("targets the current ability", () => {
    const g = selectNextGroup(bank, bandToTheta(7), [], () => 0, 1)!;
    const meanB = g.items.reduce((s, i) => s + i.b, 0) / g.items.length;
    expect(Math.abs(meanB - bandToTheta(7))).toBeLessThan(0.5);
  });

  it("never reuses a passage and avoids repeating a type", () => {
    const done: StepRecord[] = [];
    const rand = mulberry32(1);
    for (let i = 0; i < 6; i++) {
      const g = selectNextGroup(bank, 0, done, rand)!;
      expect(done.some((d) => d.slug === g.slug)).toBe(false);
      expect(done.some((d) => d.type === g.type)).toBe(false);
      done.push(g);
    }
  });

  it("skips groups with too few items when others exist", () => {
    const small: CandidateGroup = { slug: "tiny", groupIndex: 0, type: "short_answer", difficulty: 6, items: [{ b: 0, marks: 1 }] };
    const g = selectNextGroup([small, ...bank], 0, [], () => 0, 1)!;
    expect(g.slug).not.toBe("tiny");
  });

  it("returns null when nothing is left", () => {
    expect(selectNextGroup([], 0, [], Math.random)).toBeNull();
  });
});

describe("shouldStop", () => {
  it("follows the rules for a ~15 minute test", () => {
    expect(shouldStop(3, { theta: 0, se: 0.2 }, 60_000)).toBeNull(); // too few sets
    expect(shouldStop(4, { theta: 0, se: 0.4 }, 60_000)).toBe("precise");
    expect(shouldStop(4, { theta: 0, se: 0.6 }, 60_000)).toBeNull();
    expect(shouldStop(3, { theta: 0, se: 0.9 }, PLACEMENT_RULES.timeLimitMs)).toBe("time");
    expect(shouldStop(PLACEMENT_RULES.maxSteps, { theta: 0, se: 0.9 }, 0)).toBe("max_steps");
  });
});

describe("whole adaptive test (simulation)", () => {
  /** Runs the CAT for a simulated learner whose answers follow the Rasch model. */
  function simulate(trueBand: number, seed: number) {
    const bank = syntheticBank();
    const rand = mulberry32(seed);
    const done: StepRecord[] = [];
    const obs: Observation[] = [];
    let est = estimateAbility([]);
    while (!shouldStop(done.length, est, 0)) {
      const g = selectNextGroup(bank, est.theta, done, rand)!;
      for (const item of g.items) obs.push({ b: item.b, marks: 1, awarded: rand() < pCorrect(bandToTheta(trueBand), item.b) ? 1 : 0 });
      done.push(g);
      est = estimateAbility(obs);
    }
    return { est, steps: done.length };
  }

  it("places learners close to their true band", () => {
    const errors: number[] = [];
    for (const band of [4.5, 5.5, 6.5, 7.5, 8.5])
      for (let seed = 1; seed <= 20; seed++) {
        const { est, steps } = simulate(band, seed * 31 + band * 10);
        expect(steps).toBeGreaterThanOrEqual(PLACEMENT_RULES.minSteps);
        expect(steps).toBeLessThanOrEqual(PLACEMENT_RULES.maxSteps);
        errors.push(Math.abs(thetaToBand(est.theta) - band));
      }
    const mean = errors.reduce((a, b) => a + b, 0) / errors.length;
    expect(mean).toBeLessThan(0.6);
    // Nearly everyone is within one band.
    expect(errors.filter((e) => e <= 1).length / errors.length).toBeGreaterThan(0.85);
  });

  it("reports a band, CEFR level and a range around it", () => {
    const o = placementOutcome({ theta: bandToTheta(6.6), se: 0.4 });
    expect(o).toMatchObject({ band: 6.5, cefr: "B2" });
    expect(o.low).toBeLessThan(o.band);
    expect(o.high).toBeGreaterThan(o.band);
  });
});
