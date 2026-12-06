import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadBank } from "@/content/bank";
import type { Passage } from "@/lib/content/schema";
import { answerKey } from "@/lib/practice/grading";
import type { Responses } from "@/lib/practice/types";
import { createDb, type Db } from "./client";
import {
  checkPracticeItem,
  coachHistory,
  continueSession,
  currentSession,
  getSession,
  NeedsPlacementError,
  sessionView,
  startSession,
  submitTimed,
  todayPreview,
} from "./coach";
import { getPassageBySlug } from "./content";
import { runMigrations } from "./migrate";
import { recordAttempt } from "./practice";
import { setLevel } from "./progress";
import { users } from "./schema";
import { seed } from "./seed";

let dir: string;
let db: Db;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Answers are stored with the real clock, so session times start just after "now".
const T0 = new Date(Date.now() + 60_000);
const at = (ms: number) => new Date(T0.getTime() + ms);

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "ielts-coach-test-"));
  db = createDb(`file:${path.join(dir, "test.db").replace(/\\/g, "/")}`);
  await runMigrations(db);
  await seed(db, { includeBank: true });
}, 120_000);

afterAll(() => {
  db.$client.close();
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch {
    /* temp folder only */
  }
});

const bank: Passage[] = loadBank()
  .filter((b) => b.status === "approved")
  .map((b) => b.passage);

/** Keys that must never reach the browser before an item is answered. */
function secretKeys(value: unknown, found: string[] = [], trail = ""): string[] {
  if (Array.isArray(value)) value.forEach((v, i) => secretKeys(v, found, `${trail}[${i}]`));
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) {
      if (k === "answer" || k === "acceptedAnswers" || k === "evidence") found.push(`${trail}.${k}`);
      secretKeys(v, found, `${trail}.${k}`);
    }
  return found;
}

/** Answers every NOT GIVEN item of T/F/NG groups in `count` passages with FALSE (the classic confusion). */
async function confuseNotGiven(userId: string, count: number) {
  let used = 0;
  for (const p of bank) {
    const responses: Responses = {};
    for (const g of p.questionGroups)
      if (g.type === "true_false_not_given")
        for (const i of g.items) responses[i.number] = i.answer === "NOT_GIVEN" ? "FALSE" : i.answer;
    const ng = p.questionGroups.some((g) => g.type === "true_false_not_given" && g.items.some((i) => i.answer === "NOT_GIVEN"));
    if (!ng) continue;
    await recordAttempt(
      db,
      userId,
      { slug: p.slug, responses, confidence: {}, timeMs: {}, startedAt: T0.getTime() - DAY },
      { numbers: Object.keys(responses).map(Number) },
    );
    if (++used >= count) break;
  }
}

/** Answers the current practice round: all right, or all wrong. */
async function answerRound(userId: string, id: number, right: boolean) {
  const row = await getSession(db, userId, id);
  const view = await sessionView(db, userId, row);
  const material = view.practice!.material;
  const full = (await getPassageBySlug(db, material.passage.slug))!;
  const key = answerKey(full);
  for (const item of material.group.items) {
    const correct = key[item.number];
    const response = right ? correct : wrongFor(correct);
    await checkPracticeItem(db, userId, id, {
      number: item.number,
      response,
      justification: response === "NOT_GIVEN" ? "The text never mentions this either way." : undefined,
    });
  }
}

const wrongFor = (r: string | string[] | undefined): string | string[] => {
  if (Array.isArray(r)) return r.map((x) => (x === "A" ? "B" : "A")).slice(0, r.length);
  if (r === "TRUE" || r === "YES") return "NOT_GIVEN";
  if (r === "FALSE" || r === "NO") return r === "FALSE" ? "TRUE" : "YES";
  if (r === "NOT_GIVEN") return "TRUE";
  if (typeof r === "string" && /^[A-Z]$/.test(r)) return r === "A" ? "B" : "A";
  if (typeof r === "string" && /^[ivx]+$/.test(r)) return r === "i" ? "ii" : "i";
  return "zzzz";
};

async function newLearner(id: string, level: number) {
  await db.insert(users).values({ id, displayName: id }).onConflictDoNothing();
  await setLevel(db, id, level);
}

/** Runs a whole daily session; practice answered all right or all wrong, transfer all right. */
async function runDaily(userId: string, now: Date, practiceRight: boolean) {
  let row = await startSession(db, userId, now, 42);
  expect(row.kind).toBe("daily");
  row = await continueSession(db, userId, row.id, "diagnose", now);
  if (row.stage === "teach") row = await continueSession(db, userId, row.id, "teach", now);
  expect(row.stage).toBe("practice");
  while ((await getSession(db, userId, row.id)).stage === "practice") await answerRound(userId, row.id, practiceRight);
  row = await getSession(db, userId, row.id);
  if (row.stage === "transfer") {
    const view = await sessionView(db, userId, row, now);
    const full = (await getPassageBySlug(db, view.timed!.passage.slug))!;
    ({ row } = await submitTimed(db, userId, row.id, { responses: answerKey(full), confidence: {}, timeMs: {} }, now));
  }
  if (row.stage === "review") row = await continueSession(db, userId, row.id, "review", now);
  expect(row.status).toBe("completed");
  return row;
}

let lastAnswerBefore = 0;

describe("coached session", () => {
  it("sends a learner without a level to the placement test", async () => {
    await db.insert(users).values({ id: "fresh", displayName: "fresh" }).onConflictDoNothing();
    await expect(startSession(db, "fresh", T0)).rejects.toBeInstanceOf(NeedsPlacementError);
  });

  it("diagnoses one target from the error log and explains it in plain words", async () => {
    await newLearner("a", 6);
    await confuseNotGiven("a", 4);
    lastAnswerBefore = (await coachHistory(db, "a")).at(-1)!.answerId;
    // The home page shows the same target before the session starts, without starting it.
    const preview = await todayPreview(db, "a", T0);
    expect(preview?.kind).toBe("daily");
    expect(await currentSession(db, "a", T0)).toBeNull();
    const row = await startSession(db, "a", T0, 1);
    const view = await sessionView(db, "a", row, T0);
    expect(view.kind).toBe("daily");
    expect(view.stage).toBe("diagnose");
    expect(view.target?.type).toBe("true_false_not_given");
    expect(view.target?.message).toMatch(/^You confused NOT GIVEN with FALSE in \d+ of your last 10 True \/ False \/ Not Given questions\.$/);
    expect(view.before.total).toBe(10);
    if (preview?.kind === "daily") {
      expect(preview.message).toBe(view.target?.message);
      expect(preview.before).toEqual(view.before);
    }
    expect((await todayPreview(db, "a", T0))?.kind).toBe("resume");
  });

  it("teaches from the learner's own mistake, then never sends answers before they are given", async () => {
    let row = (await currentSession(db, "a", T0))!;
    row = await continueSession(db, "a", row.id, "diagnose", T0);
    expect(row.stage).toBe("teach");
    const teach = (await sessionView(db, "a", row, T0)).teach!;
    expect(teach.kind).toBe("mistake");
    if (teach.kind === "mistake") {
      expect(teach.yourAnswer).toBe("FALSE");
      expect(teach.correctAnswer).toBe("NOT GIVEN");
    }
    row = await continueSession(db, "a", row.id, "teach", T0);
    const practice = await sessionView(db, "a", row, T0);
    expect(practice.stage).toBe("practice");
    expect(practice.practice!.material.group.type).toBe("true_false_not_given");
    expect(secretKeys(practice.practice!.material)).toEqual([]);
    // Just above the level (6 → 6.5), or the nearest band the bank has.
    expect(Math.abs(practice.practice!.band - 6.5)).toBeLessThanOrEqual(0.5);
  });

  it("resumes the same session after a reload", async () => {
    const again = await startSession(db, "a", at(HOUR), 99);
    const current = await currentSession(db, "a", at(HOUR));
    expect(again.id).toBe(current!.id);
    expect(again.stage).toBe("practice");
  });

  it("makes the next practice set harder after ≥85% and moves on to a timed transfer passage", async () => {
    const id = (await currentSession(db, "a", T0))!.id;
    const firstBand = (await sessionView(db, "a", await getSession(db, "a", id))).practice!.band;
    await answerRound("a", id, true);
    const second = await sessionView(db, "a", await getSession(db, "a", id));
    expect(second.practice!.round).toBe(2);
    expect(second.practice!.band).toBeGreaterThanOrEqual(firstBand);
    await answerRound("a", id, true);
    const transfer = await sessionView(db, "a", await getSession(db, "a", id), T0);
    expect(transfer.stage).toBe("transfer");
    expect(transfer.timed!.passage.questionGroups.some((g) => g.type === "true_false_not_given")).toBe(true);
    // At the learner's level (6), not a far easier passage.
    expect(Math.abs(transfer.timed!.band - 6)).toBeLessThanOrEqual(0.5);
    expect(secretKeys(transfer.timed!.passage)).toEqual([]);
  });

  it("ends with an honest before/after summary built from stored answers", async () => {
    let row = (await currentSession(db, "a", T0))!;
    const view = await sessionView(db, "a", row, T0);
    const full = (await getPassageBySlug(db, view.timed!.passage.slug))!;
    ({ row } = await submitTimed(db, "a", row.id, { responses: answerKey(full), confidence: {}, timeMs: {} }, at(HOUR)));
    if (row.stage === "review") row = await continueSession(db, "a", row.id, "review", at(HOUR));
    expect(row.status).toBe("completed");
    const s = (await sessionView(db, "a", row)).summary!;
    expect(s.kind).toBe("daily");
    expect(s.session!.verdict).toBe("improved");
    const history = await coachHistory(db, "a");
    const tfngToday = history.filter((h) => h.type === "true_false_not_given" && h.answerId > lastAnswerBefore);
    expect(s.session!.during.total).toBe(tfngToday.length);
    expect(s.session!.during.correct).toBe(tfngToday.filter((h) => h.correct).length);
    expect(s.session!.lines[0]).toMatch(/up from \d+\/10/);
  });

  it("makes the next practice set easier after a set below 70%", async () => {
    await newLearner("d", 6.5);
    await confuseNotGiven("d", 4);
    let row = await startSession(db, "d", T0, 21);
    row = await continueSession(db, "d", row.id, "diagnose", T0);
    row = await continueSession(db, "d", row.id, "teach", T0);
    const first = (await sessionView(db, "d", row)).practice!;
    await answerRound("d", row.id, false);
    const second = (await sessionView(db, "d", await getSession(db, "d", row.id))).practice!;
    expect(second.round).toBe(2);
    expect(second.aim).toBe(first.band - 0.5);
    expect(second.band).toBeLessThan(first.band);
  });

  it("changes the next session: a cleared target rests, a failed one continues one step easier", async () => {
    // Learner a cleared T/F/NG (100% practice): the next session picks another target.
    const next = await startSession(db, "a", at(DAY), 3);
    const v = await sessionView(db, "a", next);
    expect(v.target!.type).not.toBe("true_false_not_given");

    // Learner b fails the practice: same target next time, one step easier.
    await newLearner("b", 6);
    await confuseNotGiven("b", 4);
    const first = await runDaily("b", T0, false);
    const firstView = await sessionView(db, "b", first);
    const lastBand = firstView.summary!.practice.at(-1)!.band;
    const second = await startSession(db, "b", at(DAY), 5);
    const sv = await sessionView(db, "b", await continueSession(db, "b", (await continueSession(db, "b", second.id, "diagnose")).id, "teach"));
    expect(sv.target!.type).toBe("true_false_not_given");
    expect(sv.practice!.band).toBeLessThan(lastBand);
    expect(firstView.summary!.next).toMatch(/one step easier/);
  });
});

describe("weekly checkpoint", () => {
  it("comes after two daily sessions, is timed, and a flat result changes the plan", async () => {
    await newLearner("c", 6);
    await confuseNotGiven("c", 4);
    await runDaily("c", T0, true);
    await runDaily("c", at(DAY), true);

    // Checkpoint 1 (baseline): every answer right.
    let cp = await startSession(db, "c", at(2 * DAY), 11);
    expect(cp.kind).toBe("checkpoint");
    cp = await continueSession(db, "c", cp.id, "diagnose", at(2 * DAY));
    expect(cp.stage).toBe("checkpoint");
    let view = await sessionView(db, "c", cp, at(2 * DAY));
    expect(view.timed!.limitMs).toBe(20 * 60 * 1000);
    expect(secretKeys(view.timed!.passage)).toEqual([]);
    let full = (await getPassageBySlug(db, view.timed!.passage.slug))!;
    ({ row: cp } = await submitTimed(db, "c", cp.id, { responses: answerKey(full), confidence: {}, timeMs: {} }, at(2 * DAY + HOUR)));
    expect(cp.status).toBe("completed");
    expect((await sessionView(db, "c", cp)).summary!.checkpoint!.trend).toMatch(/^First checkpoint/);

    // Not due again within the week: a daily session instead.
    const daily = await runDaily("c", at(3 * DAY), true);
    expect(daily.kind).toBe("daily");

    // Checkpoint 2, a week later: nothing right → no gain → plan changes.
    cp = await startSession(db, "c", at(9 * DAY + HOUR), 12);
    expect(cp.kind).toBe("checkpoint");
    cp = await continueSession(db, "c", cp.id, "diagnose", at(9 * DAY + HOUR));
    view = await sessionView(db, "c", cp);
    full = (await getPassageBySlug(db, view.timed!.passage.slug))!;
    ({ row: cp } = await submitTimed(db, "c", cp.id, { responses: {}, confidence: {}, timeMs: {} }, at(9 * DAY + 2 * HOUR)));
    const summary = (await sessionView(db, "c", cp)).summary!.checkpoint!;
    expect(summary.plateau).toBe(true);
    expect(summary.trend).toMatch(/No gain/);

    const after = await startSession(db, "c", at(10 * DAY), 13);
    const av = await sessionView(db, "c", after);
    expect(after.kind).toBe("daily");
    expect(av.target!.planChange).toMatch(/changed the plan/);
    expect(av.checkpointNote).toMatch(/No gain/);
  }, 60_000);
});
