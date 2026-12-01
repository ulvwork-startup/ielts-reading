import { describe, expect, it } from "vitest";
import { buildPlan, streakOf, dayKey, type PlanInput } from "./plan";

const base: PlanInput = {
  today: new Date("2026-12-01T09:00:00"),
  examDate: new Date("2027-03-01T09:00:00"),
  targetBand: 7,
  level: 6,
  dailyMinutes: 30,
  weakestType: "matching_headings",
  dueWords: 4,
  daysSinceMock: 3,
};

describe("study plan", () => {
  it("makes 7 short daily sessions within the daily minutes", () => {
    const p = buildPlan(base);
    expect(p.days).toHaveLength(7);
    expect(p.days[0].date).toBe("2026-12-01");
    for (const d of p.days) {
      expect(d.minutes).toBeLessThanOrEqual(30);
      expect(d.tasks.length).toBeGreaterThan(0);
    }
    expect(p.days[0].tasks[0]).toMatchObject({ kind: "words", label: "Review 4 due words" });
    expect(p.days.flatMap((d) => d.tasks).some((t) => t.href === "/lessons/matching-headings")).toBe(true);
    // Interleaved: the focus changes from day to day.
    expect(new Set(p.days.slice(0, 3).map((d) => d.tasks[1].kind)).size).toBe(3);
  });

  it("judges the pace from the band gap and the days left", () => {
    expect(buildPlan(base)).toMatchObject({ gap: 1, pace: "on_track" });
    expect(buildPlan({ ...base, examDate: new Date("2027-01-15T09:00:00") }).pace).toBe("stretch"); // 6.3 of 8 weeks needed
    expect(buildPlan({ ...base, examDate: new Date("2026-12-10T09:00:00") }).pace).toBe("tight");
    expect(buildPlan({ ...base, level: 7.5 }).pace).toBe("reached");
    expect(buildPlan({ ...base, level: null }).pace).toBe("placement");
    expect(buildPlan({ ...base, level: null }).days[0].tasks[0].kind).toBe("placement");
  });

  it("schedules mock tests: one when due, two spread over the final week", () => {
    const due = buildPlan({ ...base, daysSinceMock: null });
    expect(due.days.filter((d) => d.tasks.some((t) => t.kind === "mock"))).toHaveLength(1);
    const final = buildPlan({ ...base, examDate: new Date("2026-12-07T09:00:00") });
    expect(final.days.filter((d) => d.tasks.some((t) => t.kind === "mock"))).toHaveLength(2);
    expect(final.days.at(-1)!.date).toBe("2026-12-07");
    // Short sessions never hold a 60-minute test.
    expect(buildPlan({ ...base, dailyMinutes: 20, daysSinceMock: null }).days.every((d) => d.tasks.every((t) => t.kind !== "mock"))).toBe(true);
  });
});

describe("streak", () => {
  const t = new Date("2026-12-10T12:00:00");
  const days = (...ds: string[]) => new Set(ds);
  it("counts consecutive days, without breaking before today's session", () => {
    expect(streakOf(days("2026-12-10", "2026-12-09", "2026-12-08"), t).current).toBe(3);
    expect(streakOf(days("2026-12-09", "2026-12-08"), t).current).toBe(2);
    expect(streakOf(days("2026-12-07"), t).current).toBe(0);
    expect(streakOf(days("2026-12-10", "2026-12-05", "2026-12-04"), t).thisWeek).toBe(3);
    expect(dayKey(t)).toBe("2026-12-10");
  });
});
