/**
 * Classroom mode (features 26–29): pure rules, no database. The DB layer is src/db/classes.ts.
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
