import { describe, expect, it } from "vitest";
import {
  applyPresence,
  CODE_ALPHABET,
  liveStatus,
  makeClassCode,
  MAX_EPISODE_MS,
  normalizeClassCode,
  presenceTotals,
  questionStats,
  STALE_AFTER_MS,
  weakestGroups,
  anonymousAverage,
  dueAtProblem,
  homeworkDeadline,
  homeworkState,
  weakestTypeOfWeek,
  weeklyRows,
  type PresenceCounters,
  type WeekAnswer,
} from "./classroom";

const fresh: PresenceCounters = { presence: "active", presenceSince: 0, leftCount: 0, leftMs: 0, focusLossCount: 0, focusLossMs: 0 };

describe("class codes", () => {
  it("makes 6-character codes without look-alike characters", () => {
    const code = makeClassCode();
    expect(code).toHaveLength(6);
    for (const ch of code) expect(CODE_ALPHABET).toContain(ch);
    for (const ch of "01OIL") expect(CODE_ALPHABET).not.toContain(ch);
  });

  it("normalizes what a student types", () => {
    expect(normalizeClassCode(" abc-234 ")).toBe("ABC234");
    expect(normalizeClassCode("ABC23")).toBeNull();
    expect(normalizeClassCode("ABC0OI")).toBeNull();
  });
});

describe("presence", () => {
  it("counts leaving the app and adds the time away when the student returns", () => {
    const left = applyPresence(fresh, "away", 1_000);
    expect(left.opened).toBe("left");
    expect(left.next.leftCount).toBe(1);
    const back = applyPresence(left.next, "active", 41_000);
    expect(back.closed).toEqual({ kind: "left", durationMs: 40_000 });
    expect(back.next).toMatchObject({ presence: "active", leftCount: 1, leftMs: 40_000 });
  });

  it("keeps focus losses (weak signal) apart from leaving", () => {
    const lost = applyPresence(fresh, "unfocused", 0);
    const thenLeft = applyPresence(lost.next, "away", 5_000);
    expect(thenLeft.closed).toEqual({ kind: "focus_lost", durationMs: 5_000 });
    expect(thenLeft.next).toMatchObject({ focusLossCount: 1, focusLossMs: 5_000, leftCount: 1, leftMs: 0 });
  });

  it("ignores repeated signals and caps very long episodes", () => {
    const left = applyPresence(fresh, "away", 0);
    expect(applyPresence(left.next, "away", 9_000).opened).toBeNull();
    const back = applyPresence(left.next, "active", 5 * MAX_EPISODE_MS);
    expect(back.next.leftMs).toBe(MAX_EPISODE_MS);
  });

  it("includes an ongoing episode in the live totals", () => {
    const left = applyPresence(fresh, "away", 1_000);
    expect(presenceTotals(left.next, 13_000)).toMatchObject({ leftCount: 1, leftMs: 12_000 });
  });
});

describe("live status", () => {
  const now = 100_000;
  it("tells working, away, unfocused, no signal and submitted apart", () => {
    expect(liveStatus(null, now)).toBe("not_started");
    expect(liveStatus({ presence: "active", lastSeenAt: now - 1_000, submittedAt: null }, now)).toBe("working");
    expect(liveStatus({ presence: "unfocused", lastSeenAt: now - 1_000, submittedAt: null }, now)).toBe("unfocused");
    expect(liveStatus({ presence: "away", lastSeenAt: now - 60_000, submittedAt: null }, now)).toBe("away");
    expect(liveStatus({ presence: "active", lastSeenAt: now - STALE_AFTER_MS - 1, submittedAt: null }, now)).toBe("no_signal");
    expect(liveStatus({ presence: "away", lastSeenAt: now, submittedAt: now }, now)).toBe("submitted");
  });
});

describe("class analytics", () => {
  it("lists the hardest questions first with who got them wrong", () => {
    const stats = questionStats([
      { userId: "a", number: 1, correct: true },
      { userId: "b", number: 1, correct: true },
      { userId: "a", number: 2, correct: false },
      { userId: "b", number: 2, correct: true },
      { userId: "a", number: 3, correct: false },
      { userId: "b", number: 3, correct: false },
    ]);
    expect(stats.map((s) => s.number)).toEqual([3, 2, 1]);
    expect(stats[0].wrongBy).toEqual(["a", "b"]);
  });

  it("groups students by their weakest type below the threshold", () => {
    const groups = weakestGroups([
      { userId: "a", mastery: new Map([["tfng", 0.3], ["mc", 0.5]]) },
      { userId: "b", mastery: new Map([["tfng", 0.4], ["mc", 0.9]]) },
      { userId: "c", mastery: new Map([["mc", 0.2]]) },
      { userId: "d", mastery: new Map([["mc", 0.95]]) },
    ]);
    expect(groups).toEqual([
      { type: "tfng", userIds: ["a", "b"] },
      { type: "mc", userIds: ["c"] },
    ]);
  });
});

describe("homework (feature 31)", () => {
  const now = 1_000_000_000_000;
  const min = 60_000;
  it("accepts a due time between 10 minutes and 60 days away", () => {
    expect(dueAtProblem(now + 9 * min, now)).toMatch(/10 minutes/);
    expect(dueAtProblem(now + 10 * min, now)).toBeNull();
    expect(dueAtProblem(now + 61 * 86_400_000, now)).toMatch(/60 days/);
    expect(dueAtProblem(Number.NaN, now)).toMatch(/Choose/);
  });
  it("a student's own deadline never passes the due time", () => {
    expect(homeworkDeadline(now, 20 * min, now + 60 * min)).toBe(now + 20 * min);
    expect(homeworkDeadline(now, 20 * min, now + 5 * min)).toBe(now + 5 * min);
  });
  it("tells to do / in progress / submitted / missed", () => {
    const hw = { timeLimitMs: 20 * min, dueAt: now + 60 * min };
    const grace = 2 * min;
    expect(homeworkState({ startedAt: null, submittedAt: null }, hw, now, grace)).toBe("to_do");
    expect(homeworkState({ startedAt: null, submittedAt: null }, hw, now + 61 * min, grace)).toBe("missed");
    expect(homeworkState({ startedAt: now, submittedAt: null }, hw, now + 21 * min, grace)).toBe("in_progress");
    expect(homeworkState({ startedAt: now, submittedAt: null }, hw, now + 23 * min, grace)).toBe("missed");
    expect(homeworkState({ startedAt: now, submittedAt: now + 5 * min }, hw, now + 99 * min, grace)).toBe("submitted");
  });
});

describe("anonymous class average (feature 33)", () => {
  it("is hidden below 3 submissions", () => {
    expect(anonymousAverage([])).toBeNull();
    expect(anonymousAverage([0.5, 1])).toBeNull();
    expect(anonymousAverage([0.5, 1, 0.75])).toBe(75);
  });
});

describe("weekly class summary (feature 32)", () => {
  const day = 86_400_000;
  const a = (userId: string, at: number, correct: boolean, type = "tfng"): WeekAnswer => ({ userId, attemptId: 1, at, correct, type });
  it("counts active days, answers, accuracy, minutes and homework, and flags who needs attention", () => {
    const rows = weeklyRows(["ali", "bea"], {
      answers: [a("ali", 0, true), a("ali", 1000, false), a("ali", 2 * day, true)],
      attempts: [
        { userId: "ali", startedAt: 0, finishedAt: 10 * 60_000 },
        { userId: "ali", startedAt: 0, finishedAt: 10 * 60 * 60_000 }, // left open: capped at 90 min
        { userId: "ali", startedAt: 0, finishedAt: null },
      ],
      homework: [
        { userId: "ali", state: "submitted" },
        { userId: "bea", state: "missed" },
        { userId: "bea", state: "to_do" },
      ],
    });
    expect(rows[0]).toEqual({
      userId: "ali", activeDays: 2, answers: 3, accuracyPct: 67, minutes: 100,
      homeworkSet: 1, homeworkDone: 1, homeworkMissed: 0, flags: [],
    });
    // The open homework Bea has not done yet does not count against her.
    expect(rows[1]).toMatchObject({ answers: 0, accuracyPct: null, homeworkSet: 1, homeworkMissed: 1, flags: ["no_practice", "missed_homework"] });
  });
  it("counts days in the given UTC offset", () => {
    // 23:30 and 00:30 UTC are the same day at UTC+4 (03:30 and 04:30).
    const t = 10 * day - 30 * 60_000;
    expect(weeklyRows(["ali"], { answers: [a("ali", t, true), a("ali", t + 3_600_000, true)], attempts: [], homework: [] })[0].activeDays).toBe(2);
    expect(weeklyRows(["ali"], { answers: [a("ali", t, true), a("ali", t + 3_600_000, true)], attempts: [], homework: [] }, 240)[0].activeDays).toBe(1);
  });
  it("names the weakest type only with enough answers", () => {
    const few = [a("x", 0, false, "matching_headings"), a("x", 0, false, "matching_headings")];
    const tfng = [true, true, false, true, true].map((c) => a("x", 0, c, "tfng"));
    const mcq = [true, false, false, true, false, true].map((c) => a("x", 0, c, "mcq"));
    expect(weakestTypeOfWeek([...few, ...tfng, ...mcq])).toEqual({ type: "mcq", accuracyPct: 50, answers: 6 });
    expect(weakestTypeOfWeek(few)).toBeNull();
  });
});
