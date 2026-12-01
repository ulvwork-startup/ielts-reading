import { and, desc, eq, gte } from "drizzle-orm";
import { buildPlan, DAILY_MINUTES, dayKey, streakOf, type DailyMinutes, type StudyPlan } from "../lib/plan/plan";
import type { Skill } from "../lib/content/schema";
import type { Db } from "./client";
import { getLevel, getSkillMap } from "./progress";
import { answers, attempts, mockTests, placementTests, speedRecords, studyPlans, users, vocabCards, vocabReviews } from "./schema";
import { dueCount } from "./vocab";

/** Study plan (feature 22) and progress dashboard (feature 23). */

export type PlanSettings = { targetBand: number; examDate: string | null; dailyMinutes: DailyMinutes };

async function daysSinceMock(db: Db, userId: string, now: Date): Promise<number | null> {
  const [m] = await db
    .select({ at: mockTests.submittedAt })
    .from(mockTests)
    .where(and(eq(mockTests.userId, userId), eq(mockTests.status, "submitted")))
    .orderBy(desc(mockTests.id))
    .limit(1);
  return m?.at ? Math.floor((now.getTime() - m.at.getTime()) / 86_400_000) : null;
}

/** Builds this week's plan from the saved settings and the learner's current data. */
export async function planFor(db: Db, userId: string, settings: PlanSettings, now = new Date()): Promise<StudyPlan> {
  const [level, map, due, sinceMock] = await Promise.all([getLevel(db, userId), getSkillMap(db, userId), dueCount(db, userId, now), daysSinceMock(db, userId, now)]);
  return buildPlan({
    today: now,
    examDate: settings.examDate ? new Date(`${settings.examDate}T09:00:00`) : null,
    targetBand: settings.targetBand,
    level,
    dailyMinutes: settings.dailyMinutes,
    weakestType: map.weakestType?.key ?? null,
    dueWords: due,
    daysSinceMock: sinceMock,
  });
}

export async function savePlan(db: Db, userId: string, settings: PlanSettings, now = new Date()): Promise<StudyPlan> {
  if (!DAILY_MINUTES.includes(settings.dailyMinutes)) throw new Error("Invalid daily minutes");
  if (settings.targetBand < 4 || settings.targetBand > 9 || (settings.targetBand * 2) % 1 !== 0) throw new Error("Invalid target band");
  const plan = await planFor(db, userId, settings, now);
  await db
    .insert(users)
    .values({ id: userId, displayName: "Learner", targetBand: settings.targetBand, examDate: settings.examDate })
    .onConflictDoUpdate({ target: users.id, set: { targetBand: settings.targetBand, examDate: settings.examDate } });
  await db.insert(studyPlans).values({ userId, targetBand: settings.targetBand, examDate: settings.examDate, dailyMinutes: settings.dailyMinutes, plan, createdAt: now });
  return plan;
}

/** The saved settings and a plan refreshed for today (due words and weakest type change daily). */
export async function currentPlan(db: Db, userId: string, now = new Date()): Promise<{ settings: PlanSettings; plan: StudyPlan } | null> {
  const [row] = await db.select().from(studyPlans).where(eq(studyPlans.userId, userId)).orderBy(desc(studyPlans.id)).limit(1);
  if (!row) return null;
  const settings: PlanSettings = { targetBand: row.targetBand, examDate: row.examDate, dailyMinutes: row.dailyMinutes as DailyMinutes };
  return { settings, plan: await planFor(db, userId, settings, now) };
}

export type BandPoint = { date: string; band: number; source: "placement" | "mock" };

export type Dashboard = {
  level: number | null;
  targetBand: number | null;
  bandTrend: BandPoint[];
  radar: { skill: Skill; mastery: number | null; attempts: number }[];
  streak: { current: number; thisWeek: number };
  activity: { date: string; active: boolean }[];
  totals: { questions: number; mocks: number; words: number };
  badges: { key: string; label: string; earned: boolean }[];
};

export async function dashboard(db: Db, userId: string, now = new Date()): Promise<Dashboard> {
  const [placements, mocks, map, level, user] = await Promise.all([
    db.select({ at: placementTests.finishedAt, band: placementTests.band }).from(placementTests).where(and(eq(placementTests.userId, userId), eq(placementTests.status, "completed"))),
    db.select({ at: mockTests.submittedAt, band: mockTests.band }).from(mockTests).where(and(eq(mockTests.userId, userId), eq(mockTests.status, "submitted"))),
    getSkillMap(db, userId),
    getLevel(db, userId),
    db.select({ target: users.targetBand }).from(users).where(eq(users.id, userId)),
  ]);
  const bandTrend: BandPoint[] = [
    ...placements.filter((p) => p.at && p.band !== null).map((p) => ({ at: p.at!, band: p.band!, source: "placement" as const })),
    ...mocks.filter((m) => m.at && m.band !== null).map((m) => ({ at: m.at!, band: m.band!, source: "mock" as const })),
  ]
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .map((p) => ({ date: p.at.toISOString(), band: p.band, source: p.source }));

  // Activity: any practice, review or drill on a day (last 8 weeks).
  const since = new Date(now.getTime() - 56 * 86_400_000);
  const [a, v, s] = await Promise.all([
    db.select({ at: attempts.startedAt }).from(attempts).where(and(eq(attempts.userId, userId), gte(attempts.startedAt, since))),
    db
      .select({ at: vocabReviews.reviewedAt })
      .from(vocabReviews)
      .innerJoin(vocabCards, eq(vocabReviews.cardId, vocabCards.id))
      .where(and(eq(vocabCards.userId, userId), gte(vocabReviews.reviewedAt, since))),
    db.select({ at: speedRecords.createdAt }).from(speedRecords).where(and(eq(speedRecords.userId, userId), gte(speedRecords.createdAt, since))),
  ]);
  const activeDays = new Set([...a, ...v, ...s].map((r) => dayKey(r.at)));
  const streak = streakOf(activeDays, now);
  const activity = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13 + i);
    return { date: dayKey(d), active: activeDays.has(dayKey(d)) };
  });

  const [answered, words] = await Promise.all([
    db.select({ id: answers.id }).from(answers).innerJoin(attempts, eq(answers.attemptId, attempts.id)).where(eq(attempts.userId, userId)),
    db.select({ id: vocabCards.id }).from(vocabCards).where(eq(vocabCards.userId, userId)),
  ]);
  const totals = { questions: answered.length, mocks: mocks.length, words: words.length };

  return {
    level,
    targetBand: user[0]?.target ?? null,
    bandTrend,
    radar: map.skills.map((x) => ({ skill: x.key, mastery: x.mastery, attempts: x.attempts })),
    streak,
    activity,
    totals,
    // A few milestones, no pressure: nothing is lost by missing a day.
    badges: [
      { key: "placed", label: "Found your level", earned: placements.length > 0 },
      { key: "q100", label: "100 questions answered", earned: totals.questions >= 100 },
      { key: "mock", label: "First full mock test", earned: totals.mocks > 0 },
      { key: "week", label: "Studied on 5 days in a week", earned: streak.thisWeek >= 5 },
    ],
  };
}
