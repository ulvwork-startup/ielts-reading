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
  type PresenceCounters,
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
