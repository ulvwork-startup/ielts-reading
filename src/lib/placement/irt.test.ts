import { describe, expect, it } from "vitest";
import { mulberry32 } from "../lessons/progress";
import {
  bandToCefr,
  bandToTheta,
  calibrate,
  estimateAbility,
  pCorrect,
  priorDifficulty,
  roundBand,
  thetaToBand,
  type Observation,
  type Response,
} from "./irt";

describe("Rasch model", () => {
  it("gives about 62% for a learner at the passage's band", () => {
    const p = pCorrect(bandToTheta(6.5), priorDifficulty(6.5, "multiple_choice", "detail"));
    expect(p).toBeGreaterThan(0.6);
    expect(p).toBeLessThan(0.65);
  });

  it("makes harder types and inference items harder", () => {
    expect(priorDifficulty(6, "matching_headings", "main_idea")).toBeGreaterThan(priorDifficulty(6, "short_answer", "scanning"));
    expect(priorDifficulty(6, "multiple_choice", "inference")).toBeGreaterThan(priorDifficulty(6, "multiple_choice", "detail"));
    expect(priorDifficulty(8, "multiple_choice", "detail")).toBeGreaterThan(priorDifficulty(5, "multiple_choice", "detail"));
  });

  it("maps bands to CEFR", () => {
    expect([3.5, 4, 5, 5.5, 6.5, 7, 8, 8.5, 9].map(bandToCefr)).toEqual(["A2", "B1", "B1", "B2", "B2", "C1", "C1", "C2", "C2"]);
  });

  it("rounds bands to halves within 3.5–9", () => {
    expect(roundBand(6.26)).toBe(6.5);
    expect(roundBand(6.24)).toBe(6);
    expect(roundBand(1)).toBe(3.5);
    expect(roundBand(11)).toBe(9);
    expect(thetaToBand(bandToTheta(7))).toBe(7);
  });
});

describe("estimateAbility (EAP)", () => {
  const items = (bs: number[], correct: boolean[]): Observation[] => bs.map((b, i) => ({ b, marks: 1, awarded: correct[i] ? 1 : 0 }));
  const bs = [-1, -0.5, 0, 0.5, 1, 1.5];

  it("stays finite for all-correct and all-wrong answers", () => {
    const high = estimateAbility(items(bs, bs.map(() => true)));
    const low = estimateAbility(items(bs, bs.map(() => false)));
    expect(Number.isFinite(high.theta) && Number.isFinite(low.theta)).toBe(true);
    expect(high.theta).toBeGreaterThan(1.5);
    expect(low.theta).toBeLessThan(-1.5);
  });

  it("rises with more correct answers", () => {
    const thetas = [0, 2, 4, 6].map((k) => estimateAbility(items(bs, bs.map((_, i) => i < k))).theta);
    for (let i = 1; i < thetas.length; i++) expect(thetas[i]).toBeGreaterThan(thetas[i - 1]);
  });

  it("gets more precise with more answers", () => {
    const few = estimateAbility(items([0, 0], [true, false]));
    const many = estimateAbility(items(Array(20).fill(0), Array.from({ length: 20 }, (_, i) => i % 2 === 0)));
    expect(many.se).toBeLessThan(few.se);
    expect(Math.abs(many.theta)).toBeLessThan(0.2);
  });

  it("counts a two-mark item as two trials", () => {
    const two = estimateAbility([{ b: 0, marks: 2, awarded: 2 }]);
    const one = estimateAbility([{ b: 0, marks: 1, awarded: 1 }]);
    expect(two.theta).toBeGreaterThan(one.theta);
  });
});

describe("calibrate", () => {
  it("recovers simulated item difficulties from answers", () => {
    const rand = mulberry32(42);
    const trueB = Array.from({ length: 30 }, (_, i) => -2 + (4 * i) / 29);
    const persons = Array.from({ length: 300 }, () => (rand() + rand() + rand() - 1.5) * 2);
    const responses: Response[] = [];
    persons.forEach((theta, p) =>
      trueB.forEach((b, i) => responses.push({ person: `p${p}`, item: `i${i}`, marks: 1, awarded: rand() < pCorrect(theta, b) ? 1 : 0 })),
    );
    // Priors are deliberately off by +0.8 and flattened: calibration must move them back.
    const priors = new Map(trueB.map((b, i) => [`i${i}`, b * 0.5 + 0.8]));
    const { items } = calibrate(responses, priors);
    expect(items.size).toBe(30);
    const errors = trueB.map((b, i) => Math.abs(items.get(`i${i}`)!.b - b));
    const priorErrors = trueB.map((b, i) => Math.abs(priors.get(`i${i}`)! - b));
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean(errors)).toBeLessThan(0.3);
    expect(mean(errors)).toBeLessThan(mean(priorErrors) / 2);
  });

  it("leaves items with too few answers on their prior", () => {
    const priors = new Map([
      ["a", 0],
      ["b", 1],
    ]);
    const responses: Response[] = [
      { person: "x", item: "a", marks: 1, awarded: 1 },
      { person: "x", item: "b", marks: 1, awarded: 0 },
    ];
    expect(calibrate(responses, priors, { minResponses: 3 }).items.size).toBe(0);
    const one = calibrate(responses, priors, { minResponses: 1 }).items;
    // A single answer only nudges the item (shrinkage towards the prior).
    expect(Math.abs(one.get("a")!.b - 0)).toBeLessThan(1);
  });
});
