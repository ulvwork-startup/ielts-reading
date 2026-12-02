import { describe, expect, it } from "vitest";
import type { QuestionType } from "../content/schema";
import {
  baselineFor,
  checkpointDue,
  checkpointTrend,
  mainConfusion,
  nextBand,
  pickTarget,
  stageAfter,
  startBand,
  summarizeSession,
  weightedErrorRate,
  type AnswerObs,
} from "./coach";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1);

/** Builds answers newest last: `pattern` is a string of 1 (right) / 0 (wrong). */
function answers(type: QuestionType, pattern: string, extra: Partial<AnswerObs> = {}, start = T0): AnswerObs[] {
  return [...pattern].map((c, i) => ({
    type,
    correct: c === "1",
    response: null,
    answer: null,
    at: start + i * 60_000,
    ...extra,
  }));
}

const TFNG: QuestionType = "true_false_not_given";
const MC: QuestionType = "multiple_choice";
const HEAD: QuestionType = "matching_headings";
const candidates: QuestionType[] = [TFNG, MC, HEAD];

describe("pickTarget", () => {
  it("picks the type with the highest recent error rate and says why", () => {
    const h = [...answers(TFNG, "1101111111"), ...answers(MC, "0101101001")];
    const t = pickTarget(h, { candidates });
    expect(t.type).toBe(MC);
    expect(t.reason).toMatchObject({ kind: "errors", wrong: 5, total: 10 });
    expect(t.message).toBe("You got 5 of your last 10 Multiple choice questions wrong: your weakest question type right now.");
  });

  it("names the confusion behind judgement errors (NOT GIVEN answered as FALSE)", () => {
    const wrongNg = { response: "FALSE", answer: "NOT_GIVEN" };
    const h: AnswerObs[] = [
      ...answers(TFNG, "0000", wrongNg),
      ...answers(TFNG, "0", { response: "TRUE", answer: "FALSE" }, T0 + 10 * 60_000),
      ...answers(TFNG, "00", wrongNg, T0 + 20 * 60_000),
      ...answers(TFNG, "111", { response: "TRUE", answer: "TRUE" }, T0 + 30 * 60_000),
    ];
    const t = pickTarget(h, { candidates });
    expect(t.type).toBe(TFNG);
    expect(t.reason).toMatchObject({ kind: "confusion", said: "FALSE", correct: "NOT_GIVEN", count: 6, total: 10 });
    expect(t.message).toBe("You confused NOT GIVEN with FALSE in 6 of your last 10 True / False / Not Given questions.");
  });

  it("weights recent mistakes more than old ones", () => {
    // Same number of errors; MC's errors are recent, headings' are old.
    const h = [...answers(MC, "1111100000"), ...answers(HEAD, "0000011111")];
    expect(pickTarget(h, { candidates: [MC, HEAD] }).type).toBe(MC);
    expect(weightedErrorRate(answers(MC, "1111100000").reverse())).toBeGreaterThan(weightedErrorRate(answers(HEAD, "0000011111").reverse()));
  });

  it("needs enough evidence: two wrong answers are not yet a measured weakness", () => {
    const h = [...answers(MC, "00"), ...answers(TFNG, "11110111")];
    expect(pickTarget(h, { candidates: [MC, TFNG] }).type).toBe(TFNG);
  });

  it("builds the least-practised type when nothing is weak yet", () => {
    const h = [...answers(TFNG, "11111"), ...answers(MC, "111")];
    const t = pickTarget(h, { candidates });
    expect(t.type).toBe(HEAD);
    expect(t.reason.kind).toBe("new");
    expect(t.message).toContain("not practised Matching headings");
  });

  it("rests a target the last session cleared, keeps one it did not", () => {
    const h = [...answers(MC, "0101101001"), ...answers(TFNG, "1101111110")];
    const cleared = { target: MC, practiceAccuracy: 0.9, lastBand: 6, lastRoundAccuracy: 1 };
    expect(pickTarget(h, { candidates, last: cleared }).type).toBe(TFNG);
    const struggling = { ...cleared, practiceAccuracy: 0.5, lastRoundAccuracy: 0.5 };
    expect(pickTarget(h, { candidates, last: struggling }).type).toBe(MC);
  });

  it("on a plateau, switches to the checkpoint's weakest type and says the plan changed", () => {
    const h = [...answers(MC, "0101101001"), ...answers(TFNG, "1101111110")];
    const t = pickTarget(h, { candidates, plateau: { avoid: [MC], prefer: HEAD } });
    expect(t.type).toBe(HEAD);
    expect(t.planChange).toMatch(/changed the plan/);
    expect(pickTarget(h, { candidates, plateau: { avoid: [MC], prefer: null } }).type).toBe(TFNG);
  });
});

describe("mainConfusion", () => {
  it("returns null when errors are scattered", () => {
    const h = [
      ...answers(TFNG, "0", { response: "TRUE", answer: "FALSE" }),
      ...answers(TFNG, "0", { response: "FALSE", answer: "NOT_GIVEN" }),
      ...answers(TFNG, "0", { response: "NOT_GIVEN", answer: "TRUE" }),
    ];
    expect(mainConfusion(h)).toBeNull();
  });
});

describe("difficulty", () => {
  it("steps up above 85%, down below 70%, stays in between, within the bank's bands", () => {
    expect(nextBand(6, 1)).toBe(6.5);
    expect(nextBand(6, 0.86)).toBe(6.5);
    expect(nextBand(6, 0.85)).toBe(6);
    expect(nextBand(6, 0.7)).toBe(6);
    expect(nextBand(6, 0.69)).toBe(5.5);
    expect(nextBand(8.5, 1)).toBe(8.5);
    expect(nextBand(4, 0)).toBe(4);
  });

  it("starts just above the learner's level, or continues from the last session on the same target", () => {
    expect(startBand(5.5, MC, null)).toBe(6);
    const last = { target: MC, practiceAccuracy: 0.6, lastBand: 6, lastRoundAccuracy: 0.5 };
    expect(startBand(5.5, MC, last)).toBe(5.5);
    expect(startBand(5.5, TFNG, last)).toBe(6);
    expect(startBand(5.5, MC, { ...last, lastRoundAccuracy: 1 })).toBe(6.5);
    expect(startBand(5.5, MC, null, true)).toBe(5.5);
  });
});

describe("summarizeSession", () => {
  it("reports measured change from stored numbers only", () => {
    const s = summarizeSession(TFNG, { correct: 4, total: 10 }, { correct: 7, total: 9 }, 0.42, 0.55);
    expect(s.verdict).toBe("improved");
    expect(s.lines[0]).toBe("True / False / Not Given: 7/9 (78%) today, up from 4/10 (40%) in your last answers before this session.");
    expect(s.lines[1]).toBe("Mastery on the skill map: 42% → 55%.");
  });

  it("says when there is no real change, a drop, no baseline, or too little data", () => {
    expect(summarizeSession(MC, { correct: 6, total: 10 }, { correct: 5, total: 8 }, null, null).verdict).toBe("same");
    expect(summarizeSession(MC, { correct: 8, total: 10 }, { correct: 4, total: 8 }, null, null).verdict).toBe("lower");
    expect(summarizeSession(MC, { correct: 0, total: 0 }, { correct: 4, total: 8 }, null, null).verdict).toBe("baseline");
    expect(summarizeSession(MC, { correct: 5, total: 10 }, { correct: 2, total: 2 }, null, null).verdict).toBe("too_few");
  });

  it("baseline uses only answers given before the session", () => {
    const h = [...answers(MC, "0000"), ...answers(MC, "1111", {}, T0 + DAY)];
    expect(baselineFor(h, MC, T0 + DAY)).toEqual({ correct: 0, total: 4 });
  });
});

describe("weekly checkpoint", () => {
  it("is due after the first two daily sessions and then every 7 days", () => {
    expect(checkpointDue([], 0, T0)).toBe(false);
    expect(checkpointDue([], 1, T0)).toBe(false);
    expect(checkpointDue([], 2, T0)).toBe(true);
    const cp = [{ at: T0, correct: 8, total: 13, band: 6 }];
    expect(checkpointDue(cp, 5, T0 + 6 * DAY)).toBe(false);
    expect(checkpointDue(cp, 5, T0 + 7 * DAY)).toBe(true);
  });

  it("compares with the previous checkpoint and flags a plateau", () => {
    const first = { at: T0, correct: 7, total: 13, band: 6 };
    expect(checkpointTrend([first]).plateau).toBe(false);
    const better = { at: T0 + 7 * DAY, correct: 10, total: 13, band: 6 };
    expect(checkpointTrend([first, better])).toMatchObject({ plateau: false });
    const flat = { at: T0 + 7 * DAY, correct: 7, total: 13, band: 6 };
    const t = checkpointTrend([first, flat]);
    expect(t.plateau).toBe(true);
    expect(t.message).toMatch(/No gain/);
    // Same accuracy on a harder passage still counts as progress.
    expect(checkpointTrend([first, { ...flat, band: 6.5 }]).plateau).toBe(false);
  });
});

describe("stages", () => {
  it("runs diagnose → teach → practice → transfer → review → summary", () => {
    expect(stageAfter("daily", "diagnose")).toBe("teach");
    expect(stageAfter("daily", "transfer")).toBe("review");
    expect(stageAfter("daily", "summary")).toBe("summary");
    expect(stageAfter("checkpoint", "diagnose")).toBe("checkpoint");
    expect(stageAfter("checkpoint", "checkpoint")).toBe("summary");
  });
});
