/**
 * Classroom mode (features 26–29, 31–33): pure rules, no database. The DB layer is src/db/classes.ts.
 */

// ---------- Join codes ----------

/** No look-alike characters (0/O, 1/I/L), so a code read off the board is typed right the first time. */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;

export function makeClassCode(random: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  return code;
}

/** Normalizes what a student typed ("abc 234" → "ABC234"); null when it can't be a code. */
export function normalizeClassCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== CODE_LENGTH) return null;
  for (const ch of code) if (!CODE_ALPHABET.includes(ch)) return null;
  return code;
}

// ---------- Presence (leaving the app, losing focus) ----------

/**
 * "active": the reading is on screen and focused.
 * "away": the page is hidden (other tab, other app, home screen, screen off): reliable.
 * "unfocused": the page is still visible but lost focus (e.g. an assistant overlay, notification shade,
 *   split screen): a weak signal, shown to the teacher as a flag, never as proof.
 */
export const PRESENCES = ["active", "away", "unfocused"] as const;
export type Presence = (typeof PRESENCES)[number];

export type PresenceCounters = {
  presence: Presence;
  presenceSince: number | null;
  leftCount: number;
  leftMs: number;
  focusLossCount: number;
  focusLossMs: number;
};

export type PresenceChange = {
  next: PresenceCounters;
  /** The episode that just ended (its kind and length), to close the open event row. */
  closed: { kind: "left" | "focus_lost"; durationMs: number } | null;
  /** An episode that just started. */
  opened: "left" | "focus_lost" | null;
};

const kindOf = (p: Presence): "left" | "focus_lost" | null => (p === "away" ? "left" : p === "unfocused" ? "focus_lost" : null);

/** Episodes longer than this are capped (e.g. a phone left locked): the count still shows it. */
export const MAX_EPISODE_MS = 30 * 60 * 1000;

export function applyPresence(cur: PresenceCounters, to: Presence, now: number): PresenceChange {
  if (cur.presence === to) return { next: cur, closed: null, opened: null };
  const next = { ...cur, presence: to, presenceSince: now };
  let closed: PresenceChange["closed"] = null;

  const endedKind = kindOf(cur.presence);
  if (endedKind) {
    const durationMs = Math.min(MAX_EPISODE_MS, Math.max(0, now - (cur.presenceSince ?? now)));
    closed = { kind: endedKind, durationMs };
    if (endedKind === "left") next.leftMs += durationMs;
    else next.focusLossMs += durationMs;
  }
  const opened = kindOf(to);
  if (opened === "left") next.leftCount += 1;
  if (opened === "focus_lost") next.focusLossCount += 1;
  return { next, closed, opened };
}

/** Totals including an episode that is still going on (for the live view). */
export function presenceTotals(c: PresenceCounters, now: number) {
  const ongoing = Math.min(MAX_EPISODE_MS, Math.max(0, now - (c.presenceSince ?? now)));
  return {
    leftCount: c.leftCount,
    leftMs: c.leftMs + (c.presence === "away" ? ongoing : 0),
    focusLossCount: c.focusLossCount,
    focusLossMs: c.focusLossMs + (c.presence === "unfocused" ? ongoing : 0),
  };
}

// ---------- Live status ----------

/** Heartbeats come every ~2.5 s; after this long without one the teacher sees "no signal". */
export const STALE_AFTER_MS = 10_000;
export const HEARTBEAT_MS = 2_500;

export type LiveStatus = "not_started" | "working" | "away" | "unfocused" | "no_signal" | "submitted";

export function liveStatus(
  p: { presence: Presence; lastSeenAt: number; submittedAt: number | null } | null,
  now: number,
): LiveStatus {
  if (!p) return "not_started";
  if (p.submittedAt !== null) return "submitted";
  // A hidden page can't send heartbeats, so "away" stays "away" however old the last signal is.
  if (p.presence === "away") return "away";
  if (now - p.lastSeenAt > STALE_AFTER_MS) return "no_signal";
  return p.presence === "unfocused" ? "unfocused" : "working";
}

// ---------- Question statistics (feature 27) ----------

export type AnswerRow = { userId: string; number: number; correct: boolean };
export type QuestionStat = { number: number; answered: number; correct: number; wrongBy: string[] };

/** Per question: how many answered, how many right, and who got it wrong (hardest first). */
export function questionStats(rows: AnswerRow[]): QuestionStat[] {
  const by = new Map<number, QuestionStat>();
  for (const r of rows) {
    const s = by.get(r.number) ?? { number: r.number, answered: 0, correct: 0, wrongBy: [] };
    s.answered += 1;
    if (r.correct) s.correct += 1;
    else s.wrongBy.push(r.userId);
    by.set(r.number, s);
  }
  return [...by.values()].sort((a, b) => a.correct / a.answered - b.correct / b.answered || a.number - b.number);
}

/** Groups students by their weakest question type (only types with enough answers), for "who needs what". */
export function weakestGroups(
  students: { userId: string; mastery: Map<string, number> }[],
  threshold = 0.6,
): { type: string; userIds: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const s of students) {
    let weakest: [string, number] | null = null;
    for (const [type, m] of s.mastery) if (m < threshold && (!weakest || m < weakest[1])) weakest = [type, m];
    if (weakest) groups.set(weakest[0], [...(groups.get(weakest[0]) ?? []), s.userId]);
  }
  return [...groups.entries()]
    .map(([type, userIds]) => ({ type, userIds }))
    .sort((a, b) => b.userIds.length - a.userIds.length || a.type.localeCompare(b.type));
}

// ---------- Homework (feature 31) ----------

/** A homework due time must leave at least this long to do it, and be at most HOMEWORK_MAX_DAYS away. */
export const HOMEWORK_MIN_LEAD_MS = 10 * 60_000;
export const HOMEWORK_MAX_DAYS = 60;

/** Why this due time can't be used, or null when it is fine. */
export function dueAtProblem(dueAt: number, now: number): string | null {
  if (!Number.isFinite(dueAt)) return "Choose a due date and time.";
  if (dueAt < now + HOMEWORK_MIN_LEAD_MS) return "The due time must be at least 10 minutes from now.";
  if (dueAt > now + HOMEWORK_MAX_DAYS * 86_400_000) return `The due time must be within ${HOMEWORK_MAX_DAYS} days.`;
  return null;
}

/** A student's own end time: their start plus the time limit, never past the due time. */
export function homeworkDeadline(myStart: number, timeLimitMs: number, dueAt: number): number {
  return Math.min(myStart + timeLimitMs, dueAt);
}

export type HomeworkState = "to_do" | "in_progress" | "submitted" | "missed";

/**
 * Where one student is with a homework. "missed": not submitted and it can no longer be submitted
 * (due time passed without a start, or their own time plus the grace period ran out).
 */
export function homeworkState(
  p: { startedAt: number | null; submittedAt: number | null },
  hw: { timeLimitMs: number; dueAt: number },
  now: number,
  graceMs: number,
): HomeworkState {
  if (p.submittedAt !== null) return "submitted";
  if (p.startedAt === null) return now < hw.dueAt ? "to_do" : "missed";
  return now <= homeworkDeadline(p.startedAt, hw.timeLimitMs, hw.dueAt) + graceMs ? "in_progress" : "missed";
}

// ---------- Anonymous class statistics (feature 33) ----------

/** Below this many submissions the class average is hidden: with 1 or 2, a student could work out a classmate's score. */
export const MIN_ANONYMOUS_GROUP = 3;

/** Class average in percent (0–100), or null when too few students submitted. */
export function anonymousAverage(pcts: number[]): number | null {
  if (pcts.length < MIN_ANONYMOUS_GROUP) return null;
  return Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 100);
}

// ---------- Weekly class summary (feature 32) ----------

export const WEEK_MS = 7 * 86_400_000;
/** One practice attempt longer than this counts as this long (a tab left open overnight). */
export const MAX_ATTEMPT_MINUTES = 90;
/** A question type needs this many answers in the week before it can be called the class's weakest. */
export const MIN_TYPE_ANSWERS = 5;

export type WeekAnswer = { userId: string; attemptId: number; at: number; correct: boolean; type: string };
export type WeekAttempt = { userId: string; startedAt: number; finishedAt: number | null };
export type WeekHomework = { userId: string; state: HomeworkState };

export type WeekRow = {
  userId: string;
  activeDays: number;
  answers: number;
  accuracyPct: number | null;
  minutes: number;
  /** Homework that counts this week: done, or no longer doable (missed). Open homework not yet done is left out. */
  homeworkSet: number;
  homeworkDone: number;
  homeworkMissed: number;
  flags: ("no_practice" | "missed_homework")[];
};

/** Calendar day of a timestamp in the given UTC offset (minutes east of UTC), for counting active days. */
const dayKey = (t: number, offsetMin: number) => Math.floor((t + offsetMin * 60_000) / 86_400_000);

/**
 * Per student, the last 7 days: active days, answers, accuracy, minutes, homework, and flags for the teacher.
 * Inputs are already limited to the week and to the class roster.
 */
export function weeklyRows(
  userIds: string[],
  data: { answers: WeekAnswer[]; attempts: WeekAttempt[]; homework: WeekHomework[] },
  offsetMin = 0,
): WeekRow[] {
  return userIds.map((userId) => {
    const mine = data.answers.filter((a) => a.userId === userId);
    const correct = mine.filter((a) => a.correct).length;
    const minutes = data.attempts
      .filter((a) => a.userId === userId && a.finishedAt !== null)
      .reduce((m, a) => m + Math.min(MAX_ATTEMPT_MINUTES, Math.max(0, (a.finishedAt! - a.startedAt) / 60_000)), 0);
    const hw = data.homework.filter((h) => h.userId === userId);
    const homeworkMissed = hw.filter((h) => h.state === "missed").length;
    const flags: WeekRow["flags"] = [];
    if (mine.length === 0) flags.push("no_practice");
    if (homeworkMissed > 0) flags.push("missed_homework");
    return {
      userId,
      activeDays: new Set(mine.map((a) => dayKey(a.at, offsetMin))).size,
      answers: mine.length,
      accuracyPct: mine.length ? Math.round((correct / mine.length) * 100) : null,
      minutes: Math.round(minutes),
      homeworkSet: hw.filter((h) => h.state === "submitted" || h.state === "missed").length,
      homeworkDone: hw.filter((h) => h.state === "submitted").length,
      homeworkMissed,
      flags,
    };
  });
}

/** The question type the class got wrong most this week (enough answers only), or null. */
export function weakestTypeOfWeek(answers: WeekAnswer[]): { type: string; accuracyPct: number; answers: number } | null {
  const by = new Map<string, { n: number; ok: number }>();
  for (const a of answers) {
    const s = by.get(a.type) ?? { n: 0, ok: 0 };
    s.n += 1;
    if (a.correct) s.ok += 1;
    by.set(a.type, s);
  }
  let worst: { type: string; accuracyPct: number; answers: number } | null = null;
  for (const [type, s] of by) {
    if (s.n < MIN_TYPE_ANSWERS) continue;
    const pct = Math.round((s.ok / s.n) * 100);
    if (!worst || pct < worst.accuracyPct || (pct === worst.accuracyPct && s.n > worst.answers)) worst = { type, accuracyPct: pct, answers: s.n };
  }
  return worst;
}
