import { and, desc, eq, inArray, isNotNull, lte } from "drizzle-orm";
import {
  baselineFor,
  checkpointDue,
  checkpointTrend,
  nextBand,
  pickTarget,
  PRACTICE_ROUNDS,
  stageAfter,
  startBand,
  summarizeSession,
  type AnswerObs,
  type CheckpointResult,
  type Measure,
  type PastSession,
  type SessionSummary,
  type Stage,
  type Target,
  CHECKPOINT_STAGES,
  SESSION_STAGES,
} from "../lib/coach/coach";
import { QUESTION_TYPE_LABELS, type Evidence, type Paragraph, type QuestionGroup, type QuestionType } from "../lib/content/schema";
import { LESSONS } from "../lib/lessons/content";
import { isJudgementType, judgementFeedback, missingJustifications } from "../lib/lessons/not-given";
import { mulberry32, pickLessonGroups, type GroupRef } from "../lib/lessons/progress";
import { describeResponseFor, itemPrompt } from "../lib/practice/display";
import { ERROR_TYPE_LABELS, TYPE_TIPS, type ErrorType } from "../lib/practice/errors";
import { describeCorrectAnswer } from "../lib/practice/grading";
import { toPublicGroup, toPublicPassage, type PublicPassage } from "../lib/practice/public";
import type { Confidence, ItemResponse, Responses } from "../lib/practice/types";
import { PASSAGE_TARGET_MS } from "../lib/practice/timing";
import { bankBand, inBank } from "./bank";
import type { Db } from "./client";
import { getPassageBySlug } from "./content";
import { getLessonProgress, groupMaterial, groupRefs, fullGroup, type GroupMaterial } from "./lessons";
import { recordAttempt, type AttemptResult, type GradedItem } from "./practice";
import { getLevel } from "./progress";
import { answers, attempts, coachSessions, errorLogs, passages, questionGroups, questions, skillScores, users } from "./schema";
import { dueCards, type ReviewPrompt } from "./vocab";

/** A checked item plus NOT GIVEN feedback, safe to show once the learner has answered it. */
export type CoachChecked = GradedItem & { judgementFeedback: string | null };

type Round = {
  slug: string;
  groupIndex: number;
  /** Band of the chosen passage, and the band the coach aimed for (the bank may not have that exact band). */
  band: number;
  aim: number;
  attemptId: number | null;
  results: Record<string, CoachChecked>;
  /** Item numbers in the group (to know when the round is finished). */
  numbers: number[];
};

type Timed = {
  slug: string;
  band: number;
  startedAt: number | null;
  attemptId: number | null;
  score: number | null;
  maxScore: number | null;
  /** Marks on the target type inside the passage (transfer only). */
  target: Measure | null;
};

type ReviewMistake = { slug: string; number: number; questionId: number; result: CoachChecked | null };

type CoachState = {
  target: (Target & { label: string }) | null;
  before: Measure;
  masteryBefore: number | null;
  teach: { kind: "mistake"; answerId: number } | { kind: "example"; slug: string; groupIndex: number } | null;
  practice: Round[];
  /** The band the next session should continue from on this target. */
  transfer: Timed | null;
  checkpoint: Timed | null;
  review: { cards: number; mistakes: ReviewMistake[]; cardsDone: boolean } | null;
  plateau: boolean;
  checkpointNote: string | null;
  summary: StoredSummary | null;
};

export type StoredSummary = {
  kind: "daily" | "checkpoint";
  session: SessionSummary | null;
  masteryAfter: number | null;
  practice: { band: number; correct: number; total: number }[];
  transfer: { correct: number; total: number; band: number } | null;
  checkpoint: { correct: number; total: number; band: number; trend: string; plateau: boolean; byType: { type: QuestionType; correct: number; total: number }[] } | null;
  next: string;
};

type SessionRow = typeof coachSessions.$inferSelect;
const stateOf = (row: SessionRow) => row.state as unknown as CoachState;
/** A session left unfinished for longer than this is abandoned when a new one starts. */
const STALE_MS = 18 * 60 * 60 * 1000;
/** Item-by-item types only: template types (summary, notes, table, flow chart, diagram) need their whole group. */
const TEMPLATE_TYPES: QuestionType[] = ["summary_completion", "note_completion", "table_completion", "flow_chart_completion", "diagram_label_completion"];

// ---------- History ----------

export type HistoryRow = AnswerObs & { answerId: number; questionId: number; slug: string; number: number; band: number; attemptId: number };

/** Every stored answer of the learner on shared-bank passages, oldest first (uploaded passages never steer the coach). */
export async function coachHistory(db: Db, userId: string): Promise<HistoryRow[]> {
  const rows = await db
    .select({
      answerId: answers.id,
      questionId: answers.questionId,
      attemptId: answers.attemptId,
      correct: answers.isCorrect,
      response: answers.response,
      key: questions.answer,
      number: questions.number,
      type: questionGroups.type,
      slug: passages.slug,
      band: bankBand,
      at: answers.createdAt,
    })
    .from(answers)
    .innerJoin(attempts, eq(answers.attemptId, attempts.id))
    .innerJoin(questions, eq(answers.questionId, questions.id))
    .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
    .innerJoin(passages, eq(questionGroups.passageId, passages.id))
    .where(and(eq(attempts.userId, userId), inBank))
    .orderBy(answers.id);
  return rows.map((r) => ({
    answerId: r.answerId,
    questionId: r.questionId,
    attemptId: r.attemptId,
    slug: r.slug,
    number: r.number,
    band: r.band,
    type: r.type,
    correct: r.correct,
    response: typeof r.response === "string" ? r.response : null,
    answer: isJudgementType(r.type) && typeof r.key.answer === "string" ? r.key.answer : null,
    at: r.at.getTime(),
  }));
}

/** Question types with enough bank material for a session: a worked example plus two practice sets. */
export async function candidateTypes(refs: GroupRef[]): Promise<QuestionType[]> {
  const counts = new Map<QuestionType, number>();
  for (const r of refs) counts.set(r.type, (counts.get(r.type) ?? 0) + 1);
  return [...counts.entries()].filter(([, n]) => n >= 3).map(([t]) => t);
}

async function masteryOf(db: Db, userId: string, type: QuestionType): Promise<number | null> {
  const [row] = await db
    .select({ mastery: skillScores.mastery })
    .from(skillScores)
    .where(and(eq(skillScores.userId, userId), eq(skillScores.skill, type)));
  return row?.mastery ?? null;
}

async function sessionsOf(db: Db, userId: string) {
  return db.select().from(coachSessions).where(eq(coachSessions.userId, userId)).orderBy(desc(coachSessions.id));
}

/** Results of completed checkpoints, oldest first. */
export async function checkpointsOf(db: Db, userId: string): Promise<CheckpointResult[]> {
  const rows = (await sessionsOf(db, userId)).filter((s) => s.kind === "checkpoint" && s.status === "completed");
  return rows
    .map((s) => {
      const c = stateOf(s).checkpoint;
      return c && c.score !== null && c.maxScore !== null
        ? { at: (s.finishedAt ?? s.startedAt).getTime(), correct: c.score, total: c.maxScore, band: c.band }
        : null;
    })
    .filter((c): c is CheckpointResult => c !== null)
    .reverse();
}

function pastSession(row: SessionRow | undefined): PastSession | null {
  if (!row) return null;
  const s = stateOf(row);
  if (!s.target) return null;
  const rounds = s.practice.filter((r) => Object.keys(r.results).length > 0);
  const marks = rounds.flatMap((r) => Object.values(r.results));
  const acc = (items: CoachChecked[]) =>
    items.length === 0 ? null : items.reduce((n, i) => n + i.marksAwarded, 0) / Math.max(1, items.reduce((n, i) => n + i.maxMarks, 0));
  const last = rounds.at(-1);
  return {
    target: s.target.type,
    practiceAccuracy: acc(marks),
    lastBand: last?.band ?? null,
    lastRoundAccuracy: last ? acc(Object.values(last.results)) : null,
  };
}

// ---------- Choosing material ----------

/**
 * Picks a group of one type nearest to a band (closeness first, so difficulty really adapts), then
 * preferring passages the learner has not answered this type on; never a passage already used in this session.
 */
export function chooseGroup(refs: GroupRef[], type: QuestionType, band: number, history: HistoryRow[], exclude: Set<string>, seed: number): GroupRef | null {
  const seen = new Set(history.filter((h) => h.type === type).map((h) => h.slug));
  const pool = refs.filter((r) => r.type === type && !exclude.has(r.slug));
  if (pool.length === 0) return null;
  const rand = mulberry32(seed);
  const jitter = new Map(pool.map((r) => [`${r.slug}#${r.groupIndex}`, rand()]));
  return [...pool].sort(
    (a, b) =>
      Math.abs(a.difficulty - band) - Math.abs(b.difficulty - band) ||
      Number(seen.has(a.slug)) - Number(seen.has(b.slug)) ||
      jitter.get(`${a.slug}#${a.groupIndex}`)! - jitter.get(`${b.slug}#${b.groupIndex}`)!,
  )[0];
}

/** A full passage at (or nearest below) the level, containing `type` if given, preferring unseen passages. */
async function choosePassage(db: Db, level: number, type: QuestionType | null, history: HistoryRow[], exclude: Set<string>, seed: number) {
  const refs = await groupRefs(db);
  const bySlug = new Map<string, { slug: string; band: number; types: Set<QuestionType> }>();
  for (const r of refs) {
    const e = bySlug.get(r.slug) ?? { slug: r.slug, band: r.difficulty, types: new Set() };
    e.types.add(r.type);
    bySlug.set(r.slug, e);
  }
  const attempted = new Set(history.map((h) => h.slug));
  const rand = mulberry32(seed);
  const pool = [...bySlug.values()]
    .filter((p) => !exclude.has(p.slug) && (!type || p.types.has(type)))
    .map((p) => ({ ...p, r: rand() }));
  if (pool.length === 0) return null;
  // Closest to the level wins (easier bands before harder ones); a passage already read counts as
  // 0.75 band further away, so a fresh passage half a band off beats a re-read, but not one far off.
  const cost = (p: { slug: string; band: number }) => (p.band <= level ? level - p.band : 1.5 * (p.band - level)) + (attempted.has(p.slug) ? 0.75 : 0);
  pool.sort((a, b) => cost(a) - cost(b) || a.r - b.r);
  return pool[0];
}

// ---------- Starting ----------

export class NeedsPlacementError extends Error {
  constructor() {
    super("Take the placement test first");
  }
}

/** The session the learner should see now: one in progress, else today's last completed one, else null. */
export async function currentSession(db: Db, userId: string, now = new Date()): Promise<SessionRow | null> {
  const rows = await sessionsOf(db, userId);
  const open = rows.find((r) => r.status === "in_progress" && now.getTime() - r.startedAt.getTime() < STALE_MS);
  if (open) return open;
  const today = rows.find((r) => r.status === "completed" && r.finishedAt && sameDay(r.finishedAt, now));
  return today ?? null;
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * Starts a session: a weekly checkpoint when one is due, otherwise a daily coached session on ONE
 * target chosen from the learner's answers. Resumes the open session instead if there is one.
 */
/** The target the next daily session will work on (no writes; shared by startSession and the home preview). */
async function dailyTarget(refs: GroupRef[], rows: SessionRow[], history: HistoryRow[], checkpoints: CheckpointResult[]) {
  const completed = rows.filter((r) => r.status === "completed");
  const dailyDone = completed.filter((r) => r.kind === "daily");
  const candidates = await candidateTypes(refs);
  const last = pastSession(dailyDone[0]);
  const trend = checkpointTrend(checkpoints);
  const lastCheckpointAt = checkpoints.at(-1)?.at ?? 0;
  // A plateau changes the plan once: for the first daily session after that checkpoint.
  const plateau = trend.plateau && !dailyDone.some((r) => (r.finishedAt?.getTime() ?? 0) > lastCheckpointAt);
  let plateauOpt: { avoid: QuestionType[]; prefer: QuestionType | null } | null = null;
  if (plateau) {
    const lastCp = completed.find((r) => r.kind === "checkpoint");
    const cpAttempt = lastCp ? stateOf(lastCp).checkpoint?.attemptId : null;
    const lost = new Map<QuestionType, number>();
    for (const h of history) if (h.attemptId === cpAttempt && !h.correct) lost.set(h.type, (lost.get(h.type) ?? 0) + 1);
    const avoid = dailyDone
      .slice(0, 2)
      .map((r) => stateOf(r).target?.type)
      .filter((t): t is QuestionType => !!t);
    const prefer = [...lost.entries()].filter(([t]) => !avoid.includes(t) && candidates.includes(t)).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    plateauOpt = { avoid, prefer };
  }
  const target = pickTarget(history, { candidates, last, plateau: plateauOpt });
  return { target, last, trend, plateau };
}

/** What the home page shows before the button: the session that would start now, without starting it. */
export type TodayPreview =
  | { kind: "resume"; stage: Stage; stages: readonly Stage[]; label: string | null; message: string | null }
  | { kind: "checkpoint"; note: string }
  | {
      kind: "daily";
      label: string;
      message: string;
      planChange: string | null;
      /** Recent accuracy on the target type (the session's "before" value) and stored mastery. */
      before: Measure;
      mastery: number | null;
      doneToday: boolean;
    };

export async function todayPreview(db: Db, userId: string, now = new Date()): Promise<TodayPreview | null> {
  if ((await getLevel(db, userId)) === null) return null;
  const rows = await sessionsOf(db, userId);
  const open = rows.find((r) => r.status === "in_progress");
  if (open && now.getTime() - open.startedAt.getTime() < STALE_MS) {
    const s = stateOf(open);
    return {
      kind: "resume",
      stage: open.stage as Stage,
      stages: open.kind === "daily" ? SESSION_STAGES : CHECKPOINT_STAGES,
      label: s.target?.label ?? (open.kind === "checkpoint" ? "Weekly checkpoint" : null),
      message: s.target?.message ?? null,
    };
  }
  const history = await coachHistory(db, userId);
  const checkpoints = await checkpointsOf(db, userId);
  const dailyDone = rows.filter((r) => r.status === "completed" && r.kind === "daily");
  if (checkpointDue(checkpoints, dailyDone.length, now.getTime())) return { kind: "checkpoint", note: checkpointTrend(checkpoints).message };
  const refs = await groupRefs(db);
  const { target } = await dailyTarget(refs, rows, history, checkpoints);
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  return {
    kind: "daily",
    label: QUESTION_TYPE_LABELS[target.type],
    message: target.message,
    planChange: target.planChange,
    before: baselineFor(history, target.type, now.getTime()),
    mastery: await masteryOf(db, userId, target.type),
    doneToday: dailyDone.some((r) => (r.finishedAt?.getTime() ?? 0) >= day.getTime()),
  };
}

export async function startSession(db: Db, userId: string, now = new Date(), seed = Math.floor(Math.random() * 2 ** 31)): Promise<SessionRow> {
  const level = await getLevel(db, userId);
  if (level === null) throw new NeedsPlacementError();

  const rows = await sessionsOf(db, userId);
  const open = rows.find((r) => r.status === "in_progress");
  if (open && now.getTime() - open.startedAt.getTime() < STALE_MS) return open;
  if (open) await db.update(coachSessions).set({ status: "abandoned" }).where(eq(coachSessions.id, open.id));

  const history = await coachHistory(db, userId);
  const completed = rows.filter((r) => r.status === "completed");
  const dailyDone = completed.filter((r) => r.kind === "daily");
  const checkpoints = await checkpointsOf(db, userId);

  const empty: CoachState = {
    target: null,
    before: { correct: 0, total: 0 },
    masteryBefore: null,
    teach: null,
    practice: [],
    transfer: null,
    checkpoint: null,
    review: null,
    plateau: false,
    checkpointNote: null,
    summary: null,
  };

  if (checkpointDue(checkpoints, dailyDone.length, now.getTime())) {
    const p = await choosePassage(db, level, null, history, new Set(), seed);
    if (p) {
      const state: CoachState = {
        ...empty,
        checkpoint: { slug: p.slug, band: p.band, startedAt: null, attemptId: null, score: null, maxScore: null, target: null },
        checkpointNote: checkpointTrend(checkpoints).message,
      };
      return insertSession(db, userId, "checkpoint", state, seed, now);
    }
  }

  const refs = await groupRefs(db);
  const { target, last, trend, plateau } = await dailyTarget(refs, rows, history, checkpoints);
  const before = baselineFor(history, target.type, now.getTime());
  const masteryBefore = await masteryOf(db, userId, target.type);

  // Teach from the learner's own most recent mistake on this type; else the lesson's worked example.
  const ownMistake = [...history].reverse().find((h) => h.type === target.type && !h.correct);
  const typeRefs = refs.filter((r) => r.type === target.type);
  const example = pickLessonGroups(typeRefs, 0)?.example ?? null;
  const teach: CoachState["teach"] = ownMistake
    ? { kind: "mistake", answerId: ownMistake.answerId }
    : example
      ? { kind: "example", slug: example.slug, groupIndex: example.groupIndex }
      : null;

  const used = new Set<string>([...(ownMistake ? [ownMistake.slug] : []), ...(teach?.kind === "example" ? [teach.slug] : [])]);
  const band = startBand(level, target.type, last, plateau);
  const first = chooseGroup(refs, target.type, band, history, used, seed);
  const practice: Round[] = first ? [await newRound(db, first, band)] : [];

  const state: CoachState = {
    ...empty,
    target: { ...target, label: QUESTION_TYPE_LABELS[target.type] },
    before,
    masteryBefore,
    teach,
    practice,
    plateau,
    checkpointNote: plateau ? trend.message : null,
  };
  return insertSession(db, userId, "daily", state, seed, now);
}

async function newRound(db: Db, ref: GroupRef, aim: number): Promise<Round> {
  const p = await getPassageBySlug(db, ref.slug);
  const g = p?.questionGroups[ref.groupIndex];
  return { slug: ref.slug, groupIndex: ref.groupIndex, band: ref.difficulty, aim, attemptId: null, results: {}, numbers: g ? g.items.map((i) => i.number) : [] };
}

async function insertSession(db: Db, userId: string, kind: "daily" | "checkpoint", state: CoachState, seed: number, now: Date) {
  await db.insert(users).values({ id: userId, displayName: "Learner" }).onConflictDoNothing();
  const [row] = await db
    .insert(coachSessions)
    .values({ userId, kind, stage: "diagnose", seed, state: state as unknown as Record<string, unknown>, startedAt: now })
    .returning();
  return row;
}

async function own(db: Db, userId: string, id: number): Promise<SessionRow> {
  const [row] = await db.select().from(coachSessions).where(and(eq(coachSessions.id, id), eq(coachSessions.userId, userId)));
  if (!row) throw new Error("Session not found");
  return row;
}

async function save(db: Db, row: SessionRow, state: CoachState, stage: Stage, extra: Partial<SessionRow> = {}): Promise<SessionRow> {
  const [next] = await db
    .update(coachSessions)
    .set({ state: state as unknown as Record<string, unknown>, stage, ...extra })
    .where(eq(coachSessions.id, row.id))
    .returning();
  return next;
}

// ---------- Moving through the stages ----------

/** Leaves a stage that has no answers to check (diagnose, teach, review). */
export async function continueSession(db: Db, userId: string, id: number, from: Stage, now = new Date()): Promise<SessionRow> {
  const row = await own(db, userId, id);
  if (row.status !== "in_progress") return row;
  if (row.stage !== from) return row; // double click or stale tab: nothing to do
  if (from !== "diagnose" && from !== "teach" && from !== "review") throw new Error("This stage is finished by answering");
  const state = stateOf(row);
  let next = stageAfter(row.kind, row.stage as Stage);
  if (next === "teach" && !state.teach) next = "practice";
  if (next === "practice" && state.practice.length === 0) next = "transfer";
  if (next === "checkpoint" && state.checkpoint && state.checkpoint.startedAt === null) state.checkpoint.startedAt = now.getTime();
  if (next === "transfer") return enterTransfer(db, userId, row, state, now);
  if (next === "summary") return finish(db, userId, row, state, now);
  return save(db, row, state, next);
}

/** Targeted practice: checks one item, adapts the next round's band when a round is finished. */
export async function checkPracticeItem(
  db: Db,
  userId: string,
  id: number,
  input: { number: number; response: ItemResponse; confidence?: Confidence; justification?: string },
  now = new Date(),
): Promise<{ row: SessionRow; result: CoachChecked }> {
  const row = await own(db, userId, id);
  if (row.status !== "in_progress" || row.stage !== "practice") throw new Error("Not in practice");
  const state = stateOf(row);
  const round = state.practice.at(-1);
  if (!round || !round.numbers.includes(input.number)) throw new Error("Question is not in this practice set");
  if (round.results[input.number]) return { row, result: round.results[input.number] };

  const result = await checkOne(db, userId, round.slug, input, round.attemptId ?? undefined, now);
  round.attemptId = result.attemptId;
  round.results[input.number] = result.item;

  let stage: Stage = "practice";
  if (round.numbers.every((n) => round.results[n])) {
    const items = Object.values(round.results);
    const acc = items.reduce((n, i) => n + i.marksAwarded, 0) / Math.max(1, items.reduce((n, i) => n + i.maxMarks, 0));
    if (state.practice.length < PRACTICE_ROUNDS && state.target) {
      const refs = await groupRefs(db);
      const history = await coachHistory(db, userId);
      const used = new Set(state.practice.map((r) => r.slug));
      const aim = nextBand(round.band, acc);
      const ref = chooseGroup(refs, state.target.type, aim, history, used, row.seed + state.practice.length);
      if (ref) state.practice.push(await newRound(db, ref, aim));
      else stage = "transfer";
    } else stage = "transfer";
  }
  if (stage === "transfer") return { row: await enterTransfer(db, userId, row, state, now), result: result.item };
  return { row: await save(db, row, state, stage), result: result.item };
}

async function checkOne(
  db: Db,
  userId: string,
  slug: string,
  input: { number: number; response: ItemResponse; confidence?: Confidence; justification?: string },
  attemptId: number | undefined,
  now: Date,
): Promise<{ attemptId: number; item: CoachChecked }> {
  const p = await getPassageBySlug(db, slug);
  const group = p?.questionGroups.find((g) => g.items.some((i) => i.number === input.number));
  if (!group) throw new Error("Question not found");
  if (missingJustifications(group.type, { [input.number]: input.response }, { [input.number]: input.justification }, [input.number]).length)
    throw new Error("Explain why the answer is NOT GIVEN before checking.");
  const res = await recordAttempt(
    db,
    userId,
    {
      slug,
      responses: { [input.number]: input.response },
      confidence: input.confidence ? { [input.number]: input.confidence } : {},
      timeMs: {},
      startedAt: now.getTime(),
    },
    { mode: "practice", numbers: [input.number], attemptId, justifications: input.justification ? { [input.number]: input.justification } : {} },
  );
  const item = res.items[0];
  return {
    attemptId: res.attemptId,
    item: {
      ...item,
      judgementFeedback: isJudgementType(group.type)
        ? judgementFeedback(group.type, typeof item.response === "string" ? item.response : null, item.correctAnswer.replace(" ", "_"))
        : null,
    },
  };
}

async function enterTransfer(db: Db, userId: string, row: SessionRow, state: CoachState, now: Date): Promise<SessionRow> {
  if (!state.transfer && state.target) {
    const level = (await getLevel(db, userId)) ?? 6;
    const history = await coachHistory(db, userId);
    const used = new Set([...state.practice.map((r) => r.slug), ...(await teachSlug(db, userId, state))]);
    const p = await choosePassage(db, level, state.target.type, history, used, row.seed + 7);
    if (p) state.transfer = { slug: p.slug, band: p.band, startedAt: now.getTime(), attemptId: null, score: null, maxScore: null, target: null };
  }
  if (!state.transfer) return enterReview(db, userId, row, state, now);
  return save(db, row, state, "transfer");
}

async function teachSlug(db: Db, userId: string, state: CoachState): Promise<string[]> {
  if (!state.teach) return [];
  if (state.teach.kind === "example") return [state.teach.slug];
  const history = await coachHistory(db, userId);
  const h = history.find((x) => x.answerId === (state.teach as { answerId: number }).answerId);
  return h ? [h.slug] : [];
}

export type TimedSubmission = { responses: Responses; confidence: Record<number, Confidence>; timeMs: Record<number, number> };

/** Transfer passage or weekly checkpoint: graded as a whole passage, timed from when the stage began. */
export async function submitTimed(db: Db, userId: string, id: number, sub: TimedSubmission, now = new Date()): Promise<{ row: SessionRow; result: AttemptResult }> {
  const row = await own(db, userId, id);
  const state = stateOf(row);
  const which = row.stage === "transfer" ? "transfer" : row.stage === "checkpoint" ? "checkpoint" : null;
  const timed = which ? state[which] : null;
  if (row.status !== "in_progress" || !which || !timed) throw new Error("Nothing to submit now");
  if (timed.attemptId !== null) throw new Error("Already submitted");

  const result = await recordAttempt(db, userId, {
    slug: timed.slug,
    responses: sub.responses,
    confidence: sub.confidence,
    timeMs: sub.timeMs,
    startedAt: timed.startedAt ?? now.getTime(),
  });
  timed.attemptId = result.attemptId;
  timed.score = result.score;
  timed.maxScore = result.maxScore;
  if (which === "transfer" && state.target) {
    const t = result.items.filter((i) => i.type === state.target!.type);
    timed.target = { correct: t.reduce((n, i) => n + i.marksAwarded, 0), total: t.reduce((n, i) => n + i.maxMarks, 0) };
  }
  const next = which === "transfer" ? await enterReview(db, userId, row, state, now) : await finish(db, userId, row, state, now);
  return { row: next, result };
}

/** Retrieval block: due words from passages the learner read, and up to 3 due mistakes to answer again. */
async function enterReview(db: Db, userId: string, row: SessionRow, state: CoachState, now: Date): Promise<SessionRow> {
  if (!state.review) {
    const cards = (await dueCards(db, userId, now, 20)).filter((c) => c.passageTitle !== null);
    const used = new Set<number>();
    for (const r of state.practice) for (const item of Object.values(r.results)) used.add(item.answerId);
    const due = await db
      .select({ questionId: errorLogs.questionId, slug: passages.slug, number: questions.number, type: questionGroups.type })
      .from(errorLogs)
      .innerJoin(questions, eq(errorLogs.questionId, questions.id))
      .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
      .innerJoin(passages, eq(questionGroups.passageId, passages.id))
      .where(and(eq(errorLogs.userId, userId), isNotNull(errorLogs.nextReviewAt), lte(errorLogs.nextReviewAt, now), eq(passages.status, "approved")))
      .orderBy(errorLogs.nextReviewAt);
    const seen = new Set<number>();
    const mistakes: ReviewMistake[] = [];
    for (const d of due) {
      if (seen.has(d.questionId) || TEMPLATE_TYPES.includes(d.type) || mistakes.length >= 3) continue;
      seen.add(d.questionId);
      mistakes.push({ slug: d.slug, number: d.number, questionId: d.questionId, result: null });
    }
    state.review = { cards: Math.min(cards.length, 5), mistakes, cardsDone: cards.length === 0 };
  }
  if (state.review.cards === 0 && state.review.mistakes.length === 0) return finish(db, userId, row, state, now);
  return save(db, row, state, "review");
}

/** Answers a due mistake again (retrieval). A right answer stops it coming back (recordAttempt). */
export async function checkReviewItem(
  db: Db,
  userId: string,
  id: number,
  input: { slug: string; number: number; response: ItemResponse; justification?: string },
  now = new Date(),
): Promise<{ row: SessionRow; result: CoachChecked }> {
  const row = await own(db, userId, id);
  const state = stateOf(row);
  if (row.status !== "in_progress" || row.stage !== "review" || !state.review) throw new Error("Not in review");
  const m = state.review.mistakes.find((x) => x.slug === input.slug && x.number === input.number);
  if (!m) throw new Error("Not a due mistake in this session");
  if (m.result) return { row, result: m.result };
  const res = await checkOne(db, userId, m.slug, input, undefined, now);
  m.result = res.item;
  return { row: await save(db, row, state, "review"), result: res.item };
}

async function finish(db: Db, userId: string, row: SessionRow, state: CoachState, now: Date): Promise<SessionRow> {
  const history = await coachHistory(db, userId);
  const refs = await groupRefs(db);
  const candidates = await candidateTypes(refs);
  let summary: StoredSummary;
  if (row.kind === "checkpoint" && state.checkpoint) {
    const cp = state.checkpoint;
    const checkpoints = [
      ...(await checkpointsOf(db, userId)),
      { at: now.getTime(), correct: cp.score ?? 0, total: cp.maxScore ?? 0, band: cp.band },
    ];
    const trend = checkpointTrend(checkpoints);
    const byTypeMap = new Map<QuestionType, { correct: number; total: number }>();
    for (const h of history.filter((x) => x.attemptId === cp.attemptId)) {
      const e = byTypeMap.get(h.type) ?? { correct: 0, total: 0 };
      e.total += 1;
      if (h.correct) e.correct += 1;
      byTypeMap.set(h.type, e);
    }
    summary = {
      kind: "checkpoint",
      session: null,
      masteryAfter: null,
      practice: [],
      transfer: null,
      checkpoint: {
        correct: cp.score ?? 0,
        total: cp.maxScore ?? 0,
        band: cp.band,
        trend: trend.message,
        plateau: trend.plateau,
        byType: [...byTypeMap.entries()].map(([type, m]) => ({ type, ...m })),
      },
      next: trend.plateau
        ? "Next session: the coach picks a new focus and starts one step easier."
        : "Next session: back to your daily coached practice.",
    };
  } else {
    const t = state.target!;
    const ids = new Set<number>();
    for (const r of state.practice) for (const i of Object.values(r.results)) ids.add(i.answerId);
    const fromTransfer = state.transfer?.target ?? { correct: 0, total: 0 };
    const practiceMarks = state.practice.flatMap((r) => Object.values(r.results));
    const during: Measure = {
      correct: practiceMarks.reduce((n, i) => n + i.marksAwarded, 0) + fromTransfer.correct,
      total: practiceMarks.reduce((n, i) => n + i.maxMarks, 0) + fromTransfer.total,
    };
    const masteryAfter = await masteryOf(db, userId, t.type);
    const session = summarizeSession(t.type, state.before, during, state.masteryBefore, masteryAfter);
    const outcome = pastSession({ ...row, state: state as unknown as Record<string, unknown> });
    const tomorrow = pickTarget(history, { candidates, last: outcome });
    const nextLine =
      tomorrow.type === t.type
        ? `Next session: ${t.label} again, ${outcome?.lastRoundAccuracy !== null && (outcome?.lastRoundAccuracy ?? 0) < 0.7 ? "one step easier" : "at the band your result points to"}.`
        : `Next session: ${QUESTION_TYPE_LABELS[tomorrow.type]}. ${tomorrow.message}`;
    summary = {
      kind: "daily",
      session,
      masteryAfter,
      practice: state.practice
        .filter((r) => Object.keys(r.results).length)
        .map((r) => {
          const items = Object.values(r.results);
          return { band: r.band, correct: items.reduce((n, i) => n + i.marksAwarded, 0), total: items.reduce((n, i) => n + i.maxMarks, 0) };
        }),
      transfer: state.transfer && state.transfer.score !== null ? { correct: state.transfer.score, total: state.transfer.maxScore ?? 0, band: state.transfer.band } : null,
      checkpoint: null,
      next: nextLine,
    };
  }
  state.summary = summary;
  return save(db, row, state, "summary", { status: "completed", finishedAt: now });
}

// ---------- What the browser sees ----------

type TeachView =
  | {
      kind: "mistake";
      passage: { slug: string; title: string; difficulty: number; paragraphs: Paragraph[] };
      instructions: string;
      prompt: string;
      yourAnswer: string;
      correctAnswer: string;
      evidence: Evidence[];
      errorLabel: string;
      note: string | null;
      judgement: string | null;
      steps: string[];
      tip: string;
    }
  | { kind: "example"; passage: { slug: string; title: string; topic: string; difficulty: number; paragraphs: Paragraph[] }; group: QuestionGroup; steps: string[] };

export type SessionView = {
  id: number;
  kind: "daily" | "checkpoint";
  status: "in_progress" | "completed" | "abandoned";
  stage: Stage;
  stages: readonly Stage[];
  target: { type: QuestionType; label: string; message: string; planChange: string | null } | null;
  before: Measure;
  masteryBefore: number | null;
  lessonPassed: boolean;
  checkpointNote: string | null;
  teach: TeachView | null;
  practice: { round: number; rounds: number; band: number; aim: number; material: GroupMaterial; results: CoachChecked[]; explained: number[] } | null;
  timed: { passage: PublicPassage; startedAt: number; limitMs: number; band: number } | null;
  review: { cards: ReviewPrompt[]; mistakes: { material: GroupMaterial; number: number; result: CoachChecked | null }[] } | null;
  summary: StoredSummary | null;
};

/**
 * Public view of a session for its current stage. Before an item is answered, only public material
 * (toPublicGroup / toPublicPassage) is included; answers appear only in results of answered items
 * and in worked examples, which show a solved example by design.
 */
export async function sessionView(db: Db, userId: string, row: SessionRow, now = new Date()): Promise<SessionView> {
  const state = stateOf(row);
  const stage = row.stage as Stage;
  const lessons = state.target ? await getLessonProgress(db, userId) : [];
  const view: SessionView = {
    id: row.id,
    kind: row.kind,
    status: row.status,
    stage,
    stages: row.kind === "daily" ? SESSION_STAGES : CHECKPOINT_STAGES,
    target: state.target ? { type: state.target.type, label: state.target.label, message: state.target.message, planChange: state.target.planChange } : null,
    before: state.before,
    masteryBefore: state.masteryBefore,
    lessonPassed: lessons.some((l) => l.type === state.target?.type && l.stage === "passed"),
    checkpointNote: state.checkpointNote,
    teach: null,
    practice: null,
    timed: null,
    review: null,
    summary: state.summary,
  };

  if (stage === "teach" && state.teach && state.target) view.teach = await teachView(db, userId, state.teach, state.target.type);
  if (stage === "practice") {
    const round = state.practice.at(-1);
    if (round) {
      const material = await groupMaterial(db, { slug: round.slug, groupIndex: round.groupIndex, type: state.target!.type, difficulty: round.band });
      const results = Object.values(round.results);
      // Wrong answers the learner already explained (so a reload does not ask again).
      const ids = results.filter((r) => !r.correct).map((r) => r.answerId);
      const explained = ids.length
        ? (await db.select({ id: answers.id }).from(answers).where(and(inArray(answers.id, ids), isNotNull(answers.selfExplanation)))).map((a) => a.id)
        : [];
      if (material)
        view.practice = {
          round: state.practice.length,
          rounds: PRACTICE_ROUNDS,
          band: round.band,
          aim: round.aim ?? round.band,
          material,
          results,
          explained: results.filter((r) => explained.includes(r.answerId)).map((r) => r.number),
        };
    }
  }
  if (stage === "transfer" || stage === "checkpoint") {
    const timed = stage === "transfer" ? state.transfer : state.checkpoint;
    const p = timed ? await getPassageBySlug(db, timed.slug) : null;
    if (timed && p) view.timed = { passage: toPublicPassage(p), startedAt: timed.startedAt ?? now.getTime(), limitMs: PASSAGE_TARGET_MS, band: timed.band };
  }
  if (stage === "review" && state.review) {
    const cards = state.review.cardsDone ? [] : (await dueCards(db, userId, now, 20)).filter((c) => c.passageTitle !== null).slice(0, state.review.cards);
    const mistakes = [];
    for (const m of state.review.mistakes) {
      const p = await getPassageBySlug(db, m.slug);
      const g = p?.questionGroups.find((x) => x.items.some((i) => i.number === m.number));
      if (!p || !g) continue;
      const one = { ...g, items: g.items.filter((i) => i.number === m.number) } as QuestionGroup;
      mistakes.push({
        number: m.number,
        result: m.result,
        material: {
          ref: { slug: p.slug, groupIndex: p.questionGroups.indexOf(g), type: g.type, difficulty: p.difficulty },
          passage: { slug: p.slug, title: p.title, topic: p.topic, difficulty: p.difficulty, wordCount: p.wordCount, paragraphs: p.paragraphs },
          group: toPublicGroup(one),
        },
      });
    }
    view.review = { cards, mistakes };
  }
  return view;
}

async function teachView(db: Db, userId: string, teach: NonNullable<CoachState["teach"]>, type: QuestionType): Promise<TeachView | null> {
  const steps = LESSONS[type].steps;
  if (teach.kind === "example") {
    const full = await fullGroup(db, { slug: teach.slug, groupIndex: teach.groupIndex, type, difficulty: 0 });
    return full ? { kind: "example", passage: full.passage, group: full.group, steps } : null;
  }
  const [row] = await db
    .select({ response: answers.response, slug: passages.slug, number: questions.number, errorType: errorLogs.errorType, note: errorLogs.note })
    .from(answers)
    .innerJoin(attempts, eq(answers.attemptId, attempts.id))
    .innerJoin(questions, eq(answers.questionId, questions.id))
    .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
    .innerJoin(passages, eq(questionGroups.passageId, passages.id))
    .leftJoin(errorLogs, eq(errorLogs.answerId, answers.id))
    .where(and(eq(answers.id, teach.answerId), eq(attempts.userId, userId)));
  if (!row) return null;
  const p = await getPassageBySlug(db, row.slug);
  const group = p?.questionGroups.find((g) => g.items.some((i) => i.number === row.number));
  const item = group?.items.find((i) => i.number === row.number);
  if (!p || !group || !item) return null;
  const response = row.response as string | string[];
  const correct = describeCorrectAnswer(group, item);
  return {
    kind: "mistake",
    passage: { slug: p.slug, title: p.title, difficulty: p.difficulty, paragraphs: p.paragraphs },
    instructions: group.instructions,
    prompt: itemPrompt(group, item),
    yourAnswer: describeResponseFor(group, response),
    correctAnswer: correct,
    evidence: item.evidence,
    errorLabel: ERROR_TYPE_LABELS[(row.errorType ?? "unknown") as ErrorType],
    note: row.note,
    judgement: isJudgementType(group.type) ? judgementFeedback(group.type, typeof response === "string" ? response : null, correct.replace(" ", "_")) : null,
    steps,
    tip: TYPE_TIPS[group.type],
  };
}

/** Marks the vocabulary part of the review block as done (cards are graded through the normal word actions). */
export async function finishReviewCards(db: Db, userId: string, id: number): Promise<SessionRow> {
  const row = await own(db, userId, id);
  const state = stateOf(row);
  if (row.stage !== "review" || !state.review) return row;
  state.review.cardsDone = true;
  return save(db, row, state, "review");
}

export async function getSession(db: Db, userId: string, id: number): Promise<SessionRow> {
  return own(db, userId, id);
}

/** Completed sessions with their summaries, newest first (for the progress page). */
export async function sessionHistory(db: Db, userId: string, limit = 20) {
  const rows = await db
    .select()
    .from(coachSessions)
    .where(and(eq(coachSessions.userId, userId), inArray(coachSessions.status, ["completed"])))
    .orderBy(desc(coachSessions.finishedAt))
    .limit(limit);
  return rows.map((r) => ({ id: r.id, kind: r.kind, finishedAt: r.finishedAt, summary: stateOf(r).summary, target: stateOf(r).target?.label ?? null }));
}
