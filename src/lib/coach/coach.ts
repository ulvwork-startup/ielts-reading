import { QUESTION_TYPE_LABELS, type QuestionType } from "../content/schema";
import { LESSON_ORDER } from "../lessons/content";
import { LEVELS } from "../progress/levels";

/**
 * The coach (feature 25): turns the learner's stored answers into ONE target per session, keeps
 * practice just above their level, and reports measured change honestly.
 *
 * Research basis: deliberate practice on a specific weakness with immediate feedback (Ericsson 1993),
 * desirable difficulty, i.e. success around 70–85% rather than near 100% (Bjork 1994), worked examples
 * from the learner's own errors, and transfer to a full timed passage.
 *
 * Everything here is pure: the database layer (src/db/coach.ts) supplies the history.
 */

/** Recent answers of a type that count for choosing a target. */
export const RECENT_WINDOW = 10;
/** A type needs at least this many recent answers before its error rate is trusted. */
export const MIN_EVIDENCE = 3;
/** Older answers count less: weight = DECAY^age (0 = newest). */
export const DECAY = 0.85;
/** Practice success band: above UP_AT the next set gets harder, below DOWN_AT easier. */
export const UP_AT = 0.85;
export const DOWN_AT = 0.7;
export const BAND_STEP = 0.5;
/** Targeted practice is this many question groups (rounds). */
export const PRACTICE_ROUNDS = 2;
/** A weekly timed checkpoint is due this many days after the previous one. */
export const CHECKPOINT_EVERY_DAYS = 7;
/** Smallest change in accuracy that counts as a real gain or drop (10 points). */
export const MEANINGFUL_CHANGE = 0.1;
/** Fewer target answers than this in a session are too few to judge change. */
export const MIN_JUDGED = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

/** One stored answer, as the coach sees it. */
export type AnswerObs = {
  type: QuestionType;
  correct: boolean;
  /** The learner's response for single-label types (TRUE, NOT_GIVEN, B...), else null. */
  response: string | null;
  /** The correct label for judgement types (TRUE/FALSE/NOT_GIVEN/YES/NO), else null. */
  answer: string | null;
  /** When it was answered (ms since epoch). */
  at: number;
};

export type TargetReason =
  | { kind: "confusion"; wrong: number; total: number; said: string; correct: string; count: number }
  | { kind: "errors"; wrong: number; total: number }
  | { kind: "new"; total: number };

export type Target = {
  type: QuestionType;
  reason: TargetReason;
  /** Plain-language reason shown to the learner. */
  message: string;
  /** Set when a checkpoint plateau changed the plan. */
  planChange: string | null;
};

/** What the coach remembers about the previous daily session. */
export type PastSession = {
  target: QuestionType;
  /** Accuracy over all targeted-practice items, null if practice was not finished. */
  practiceAccuracy: number | null;
  /** Band of the last practice round and its accuracy. */
  lastBand: number | null;
  lastRoundAccuracy: number | null;
};

const label = (t: QuestionType) => QUESTION_TYPE_LABELS[t];
const show = (answer: string) => answer.replace(/_/g, " ");
const isJudgement = (t: QuestionType) => t === "true_false_not_given" || t === "yes_no_not_given";

/** Newest-first answers of one type, at most RECENT_WINDOW. */
function recentOf(history: AnswerObs[], type: QuestionType): AnswerObs[] {
  return history
    .filter((h) => h.type === type)
    .sort((a, b) => b.at - a.at)
    .slice(0, RECENT_WINDOW);
}

/** Error rate with recent answers weighted more (0..1). */
export function weightedErrorRate(recent: AnswerObs[]): number {
  let w = 1;
  let sum = 0;
  let wrong = 0;
  for (const r of recent) {
    sum += w;
    if (!r.correct) wrong += w;
    w *= DECAY;
  }
  return sum === 0 ? 0 : wrong / sum;
}

/** The most frequent wrong label → correct label pair among judgement answers, if it explains the errors. */
export function mainConfusion(recent: AnswerObs[]): { said: string; correct: string; count: number } | null {
  const counts = new Map<string, number>();
  for (const r of recent) {
    if (r.correct || !r.response || !r.answer) continue;
    const key = `${r.response}>${r.answer}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const wrong = recent.filter((r) => !r.correct).length;
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!best || best[1] < 2 || best[1] * 2 < wrong) return null;
  const [said, correct] = best[0].split(">");
  return { said, correct, count: best[1] };
}

export function targetMessage(type: QuestionType, reason: TargetReason): string {
  switch (reason.kind) {
    case "confusion":
      return `You confused ${show(reason.correct)} with ${show(reason.said)} in ${reason.count} of your last ${reason.total} ${label(type)} questions.`;
    case "errors":
      return `You got ${reason.wrong} of your last ${reason.total} ${label(type)} questions wrong: your weakest question type right now.`;
    case "new":
      return reason.total === 0
        ? `You have not practised ${label(type)} questions yet, so this is the next type to build.`
        : `You have answered only ${reason.total} ${label(type)} question${reason.total === 1 ? "" : "s"} so far, so this is the next type to build.`;
  }
}

export type PickOptions = {
  /** Types with enough bank material for a session. */
  candidates: QuestionType[];
  /** The previous daily session: a target cleared there (≥ UP_AT) rests for one session. */
  last?: PastSession | null;
  /** Checkpoint plateau: avoid these targets and prefer the type that cost most marks in the checkpoint. */
  plateau?: { avoid: QuestionType[]; prefer: QuestionType | null } | null;
};

/**
 * Picks ONE target: the candidate type with the highest recency-weighted error rate among those with
 * enough evidence. A type cleared in the last session is skipped once; when nothing has errors
 * (or there is too little evidence) the least-practised type is next.
 */
export function pickTarget(history: AnswerObs[], opts: PickOptions): Target {
  const order = (t: QuestionType) => {
    const i = LESSON_ORDER.indexOf(t);
    return i === -1 ? LESSON_ORDER.length : i;
  };
  const cleared = opts.last && opts.last.practiceAccuracy !== null && opts.last.practiceAccuracy >= UP_AT ? opts.last.target : null;
  const avoid = new Set<QuestionType>([...(opts.plateau?.avoid ?? []), ...(cleared ? [cleared] : [])]);
  let pool = opts.candidates.filter((t) => !avoid.has(t));
  if (pool.length === 0) pool = [...opts.candidates];
  if (pool.length === 0) throw new Error("No question types available");

  const planChange = opts.plateau
    ? "Your last two checkpoints showed no gain, so the coach changed the plan: a new focus, starting one step easier."
    : null;

  const prefer = opts.plateau?.prefer;
  if (prefer && pool.includes(prefer)) return build(prefer, history, planChange);

  const scored = pool
    .map((type) => {
      const recent = recentOf(history, type);
      return { type, recent, rate: recent.length >= MIN_EVIDENCE ? weightedErrorRate(recent) : -1 };
    })
    .filter((s) => s.rate > 0)
    .sort((a, b) => b.rate - a.rate || order(a.type) - order(b.type));
  if (scored.length > 0) return build(scored[0].type, history, planChange);

  // No measured weakness yet: build up the least-practised type, foundational types first.
  const fewest = [...pool].sort((a, b) => recentOf(history, a).length - recentOf(history, b).length || order(a) - order(b))[0];
  const total = history.filter((h) => h.type === fewest).length;
  const reason: TargetReason = { kind: "new", total };
  return { type: fewest, reason, message: targetMessage(fewest, reason), planChange };
}

function build(type: QuestionType, history: AnswerObs[], planChange: string | null): Target {
  const recent = recentOf(history, type);
  const wrong = recent.filter((r) => !r.correct).length;
  let reason: TargetReason;
  if (recent.length < MIN_EVIDENCE || wrong === 0) reason = { kind: "new", total: history.filter((h) => h.type === type).length };
  else {
    const c = isJudgement(type) ? mainConfusion(recent) : null;
    reason = c ? { kind: "confusion", wrong, total: recent.length, ...c } : { kind: "errors", wrong, total: recent.length };
  }
  return { type, reason, message: targetMessage(type, reason), planChange };
}

// ---------- Difficulty ----------

export const clampBand = (b: number) => Math.min(LEVELS[LEVELS.length - 1], Math.max(LEVELS[0], Math.round(b * 2) / 2));

/** Next practice band from the accuracy just measured: harder above 85%, easier below 70%. */
export function nextBand(band: number, accuracy: number | null): number {
  if (accuracy === null) return clampBand(band);
  if (accuracy > UP_AT) return clampBand(band + BAND_STEP);
  if (accuracy < DOWN_AT) return clampBand(band - BAND_STEP);
  return clampBand(band);
}

/**
 * Band for the first practice round: one step above the learner's level, or, when the same target
 * continues from the last session, the band that session's result points to.
 */
export function startBand(level: number, type: QuestionType, last: PastSession | null | undefined, easier = false): number {
  const base =
    last && last.target === type && last.lastBand !== null ? nextBand(last.lastBand, last.lastRoundAccuracy) : clampBand(level + BAND_STEP);
  return easier ? clampBand(base - BAND_STEP) : base;
}

// ---------- Measurement ----------

export type Measure = { correct: number; total: number };
export const accuracyOf = (m: Measure): number | null => (m.total === 0 ? null : m.correct / m.total);
export const pct = (x: number | null) => (x === null ? "–" : `${Math.round(x * 100)}%`);

/** The learner's accuracy on a type over their last RECENT_WINDOW answers before `before` (ms). */
export function baselineFor(history: AnswerObs[], type: QuestionType, before: number): Measure {
  const recent = recentOf(
    history.filter((h) => h.at < before),
    type,
  );
  return { correct: recent.filter((r) => r.correct).length, total: recent.length };
}

export type Verdict = "improved" | "same" | "lower" | "baseline" | "too_few";

export type SessionSummary = {
  target: QuestionType;
  before: Measure;
  during: Measure;
  verdict: Verdict;
  /** Honest, plain sentences: what the numbers say and what they do not. */
  lines: string[];
};

/** Compares the target accuracy in this session with the learner's accuracy before it. */
export function summarizeSession(target: QuestionType, before: Measure, during: Measure, masteryBefore: number | null, masteryAfter: number | null): SessionSummary {
  const a = accuracyOf(before);
  const b = accuracyOf(during);
  let verdict: Verdict;
  if (during.total < MIN_JUDGED) verdict = "too_few";
  else if (a === null) verdict = "baseline";
  else if (b! - a >= MEANINGFUL_CHANGE) verdict = "improved";
  else if (a - b! >= MEANINGFUL_CHANGE) verdict = "lower";
  else verdict = "same";

  const name = label(target);
  const lines: string[] = [];
  const now = `${during.correct}/${during.total} (${pct(b)})`;
  const then = `${before.correct}/${before.total} (${pct(a)})`;
  switch (verdict) {
    case "improved":
      lines.push(`${name}: ${now} today, up from ${then} in your last answers before this session.`);
      break;
    case "same":
      lines.push(`${name}: ${now} today, about the same as ${then} before. No real change yet: one session rarely moves a skill.`);
      break;
    case "lower":
      lines.push(`${name}: ${now} today, down from ${then} before. The coach will adjust your next session to this result.`);
      break;
    case "baseline":
      lines.push(`${name}: ${now} today. This is your first measurement for this type, so there is nothing to compare yet.`);
      break;
    case "too_few":
      lines.push(`${name}: only ${during.total} answer${during.total === 1 ? "" : "s"} today, too few to say whether you improved.`);
      break;
  }
  if (masteryBefore !== null && masteryAfter !== null)
    lines.push(`Mastery on the skill map: ${pct(masteryBefore)} → ${pct(masteryAfter)}.`);
  return { target, before, during, verdict, lines };
}

// ---------- Weekly checkpoint ----------

export type CheckpointResult = { at: number; correct: number; total: number; band: number };

/** Daily sessions before the first checkpoint: it is taken early, as the baseline later checkpoints improve on. */
export const FIRST_CHECKPOINT_AFTER = 2;

/** Due after the first FIRST_CHECKPOINT_AFTER daily sessions, then once a week. */
export function checkpointDue(checkpoints: CheckpointResult[], completedDaily: number, now: number): boolean {
  if (completedDaily < FIRST_CHECKPOINT_AFTER) return false;
  const last = [...checkpoints].sort((a, b) => b.at - a.at)[0];
  return !last || now - last.at >= CHECKPOINT_EVERY_DAYS * DAY_MS;
}

export type CheckpointTrend = { delta: number | null; plateau: boolean; message: string };

/**
 * Compares the latest checkpoint with the one before. A checkpoint at a higher band with the same
 * accuracy still counts as progress; no gain between two checkpoints is a plateau and changes the plan.
 */
export function checkpointTrend(checkpoints: CheckpointResult[]): CheckpointTrend {
  const sorted = [...checkpoints].sort((a, b) => a.at - b.at);
  const last = sorted.at(-1);
  const prev = sorted.at(-2);
  if (!last) return { delta: null, plateau: false, message: "No checkpoint yet." };
  const lastAcc = last.correct / Math.max(1, last.total);
  if (!prev)
    return {
      delta: null,
      plateau: false,
      message: `First checkpoint: ${last.correct}/${last.total} (${pct(lastAcc)}) at Band ${last.band.toFixed(1)}. Next week's checkpoint will show your change.`,
    };
  const prevAcc = prev.correct / Math.max(1, prev.total);
  const delta = lastAcc - prevAcc;
  const higherBand = last.band > prev.band;
  const gained = delta >= MEANINGFUL_CHANGE / 2 || (higherBand && delta > -MEANINGFUL_CHANGE / 2);
  const at = `${pct(prevAcc)} → ${pct(lastAcc)}`;
  if (gained)
    return {
      delta,
      plateau: false,
      message: higherBand
        ? `Checkpoint: ${at}, on a harder passage (Band ${prev.band.toFixed(1)} → ${last.band.toFixed(1)}). Measured progress.`
        : `Checkpoint: ${at} at Band ${last.band.toFixed(1)}. Measured progress.`,
    };
  return {
    delta,
    plateau: true,
    message: `Checkpoint: ${at}. No gain since the last checkpoint, so the coach is changing the plan.`,
  };
}

export const SESSION_STAGES = ["diagnose", "teach", "practice", "transfer", "review", "summary"] as const;
export const CHECKPOINT_STAGES = ["diagnose", "checkpoint", "summary"] as const;
export type Stage = (typeof SESSION_STAGES)[number] | (typeof CHECKPOINT_STAGES)[number];

/** The stage after `stage` for a session kind. */
export function stageAfter(kind: "daily" | "checkpoint", stage: Stage): Stage {
  const list: readonly Stage[] = kind === "daily" ? SESSION_STAGES : CHECKPOINT_STAGES;
  const i = list.indexOf(stage);
  if (i === -1) throw new Error(`Unknown stage ${stage}`);
  return list[Math.min(i + 1, list.length - 1)];
}
