import type { QuestionType } from "../content/schema";
import { QUESTION_TYPE_LABELS } from "../content/schema";
import { LEVELS } from "../progress/levels";

/**
 * Personal study plan (feature 22). Short daily sessions spread over the days before the exam
 * (distributed practice, Dunlosky et al. 2013), built around retrieval: reviews of due words,
 * practice of the weakest type, a timed passage at the learner's level, and regular mock tests.
 */

export const DAILY_MINUTES = [20, 30, 45] as const;
export type DailyMinutes = (typeof DAILY_MINUTES)[number];

export type PlanInput = {
  today: Date;
  examDate: Date | null;
  targetBand: number;
  level: number | null;
  dailyMinutes: DailyMinutes;
  weakestType: QuestionType | null;
  dueWords: number;
  /** Days since the last mock test (null = never). */
  daysSinceMock: number | null;
};

export type TaskKind = "words" | "lesson" | "passage" | "speed" | "paraphrase" | "mock" | "placement" | "mistakes";
export type PlanTask = { kind: TaskKind; label: string; minutes: number; href: string };
export type PlanDay = { date: string; weekday: string; tasks: PlanTask[]; minutes: number };

export type StudyPlan = {
  targetBand: number;
  examDate: string | null;
  dailyMinutes: DailyMinutes;
  daysLeft: number | null;
  /** Bands between the current level and the target (0 when reached). */
  gap: number | null;
  pace: "placement" | "on_track" | "stretch" | "tight" | "reached";
  message: string;
  days: PlanDay[];
};

const DAY_MS = 24 * 60 * 60 * 1000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const typeSlug = (t: QuestionType) => t.replace(/_/g, "-");

/** About how many weeks of steady practice one half band takes at this level (rough planning guide). */
const weeksPerHalfBand = (level: number) => (level < 6 ? 3 : level < 7 ? 4 : 6);

export function buildPlan(input: PlanInput): StudyPlan {
  const today = new Date(input.today.getFullYear(), input.today.getMonth(), input.today.getDate());
  const daysLeft = input.examDate ? Math.max(0, Math.round((input.examDate.getTime() - today.getTime()) / DAY_MS)) : null;
  const level = input.level;
  const gap = level === null ? null : Math.max(0, input.targetBand - Math.min(level, 9));

  let pace: StudyPlan["pace"];
  let message: string;
  if (level === null) {
    pace = "placement";
    message = "Take the placement test first: the plan starts from your level.";
  } else if (gap === 0) {
    pace = "reached";
    message = `Your level is already at Band ${input.targetBand.toFixed(1)}. Keep it steady with mixed practice and mock tests.`;
  } else {
    const needWeeks = (gap! / 0.5) * weeksPerHalfBand(level);
    const haveWeeks = daysLeft === null ? Infinity : daysLeft / 7;
    pace = haveWeeks >= needWeeks ? "on_track" : haveWeeks >= needWeeks * 0.6 ? "stretch" : "tight";
    message =
      pace === "on_track"
        ? `${gap!.toFixed(1)} bands to go. A steady ${input.dailyMinutes} minutes a day fits your timeline.`
        : pace === "stretch"
          ? `${gap!.toFixed(1)} bands in ${Math.round(haveWeeks)} weeks is ambitious. Practise every day and consider ${input.dailyMinutes === 45 ? "keeping 45" : "more"} minutes a day.`
          : `${gap!.toFixed(1)} bands in ${Math.round(haveWeeks)} weeks is very tight. Aim for steady progress, and consider a later exam date if the target band is required.`;
  }

  const lessonHref = input.weakestType ? `/lessons/${typeSlug(input.weakestType)}` : "/lessons";
  const weakLabel = input.weakestType ? QUESTION_TYPE_LABELS[input.weakestType] : "a question type";
  const finalWeek = daysLeft !== null && daysLeft <= 7;
  // Mock tests: every 2 weeks normally, twice in the final week (spread, not crammed).
  const mockDue = input.daysSinceMock === null || input.daysSinceMock >= 14;

  const days: PlanDay[] = [];
  for (let i = 0; i < 7; i++) {
    const date = new Date(today.getTime() + i * DAY_MS);
    if (daysLeft !== null && i > daysLeft) break;
    const tasks: PlanTask[] = [];
    let budget: number = input.dailyMinutes;
    const add = (t: PlanTask) => {
      if (t.minutes <= budget) {
        tasks.push(t);
        budget -= t.minutes;
      }
    };
    if (level === null && i === 0) add({ kind: "placement", label: "Placement test", minutes: Math.min(15, budget), href: "/placement" });
    // Spaced review of saved words every day (short), first.
    const words = i === 0 ? input.dueWords : 0;
    add({ kind: "words", label: words > 0 ? `Review ${words} due word${words === 1 ? "" : "s"}` : "Review due words", minutes: 5, href: "/words" });
    const isMockDay = daysLeft !== null && daysLeft >= 1 && (finalWeek ? i === Math.max(0, daysLeft - 2) || i === Math.max(0, daysLeft - 5) : mockDue && i === 5);
    if (isMockDay && input.dailyMinutes >= 30) {
      tasks.length = 0;
      budget = Math.max(input.dailyMinutes, 60);
      add({ kind: "mock", label: "Full mock test (60 min)", minutes: 60, href: "/mock" });
    } else {
      // Rotate the focus so practice is interleaved across the week.
      const focus = i % 3;
      if (focus === 0) add({ kind: "lesson", label: `Weakest type: ${weakLabel}`, minutes: 10, href: lessonHref });
      if (focus === 1) add({ kind: "speed", label: "Speed: timed reading or skimming", minutes: 10, href: "/practice/speed" });
      if (focus === 2) add({ kind: "paraphrase", label: "Paraphrase hunter", minutes: 5, href: "/practice/paraphrase" });
      add({ kind: "passage", label: level === null ? "A passage at your level" : `One passage at Band ${Math.min(level, LEVELS[LEVELS.length - 1]).toFixed(1)}`, minutes: 15, href: "/path" });
      if (budget >= 5) add({ kind: "mistakes", label: "Retry due mistakes", minutes: 5, href: "/mistakes" });
    }
    days.push({ date: iso(date), weekday: WEEKDAYS[date.getDay()], tasks, minutes: tasks.reduce((n, t) => n + t.minutes, 0) });
  }

  return {
    targetBand: input.targetBand,
    examDate: input.examDate ? iso(input.examDate) : null,
    dailyMinutes: input.dailyMinutes,
    daysLeft,
    gap,
    pace,
    message,
    days,
  };
}

// ---------- Streak (feature 23): moderate, never punishing ----------

/** Consecutive days with activity up to today (or yesterday, so the day is not "lost" before you study). */
export function streakOf(activeDays: Set<string>, today: Date): { current: number; thisWeek: number } {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let start = activeDays.has(iso(t)) ? t : new Date(t.getTime() - DAY_MS);
  let current = 0;
  while (activeDays.has(iso(start))) {
    current++;
    start = new Date(start.getTime() - DAY_MS);
  }
  let thisWeek = 0;
  for (let i = 0; i < 7; i++) if (activeDays.has(iso(new Date(t.getTime() - i * DAY_MS)))) thisWeek++;
  return { current, thisWeek };
}

export const dayKey = iso;
