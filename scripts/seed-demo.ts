/**
 * Demo learner for the hackathon presentation (docs/DEMO.md).
 *
 *   npm run demo:seed                      → data/demo.db (recreated)
 *   npm run demo:seed -- --db file:data/x.db
 *
 * Builds a fresh database (migrations + seed + bank), then simulates two weeks of a learner around
 * Band 6 who confuses NOT GIVEN with FALSE: a placement test, practice with mistakes, daily coached
 * sessions that slowly improve, and two weekly checkpoints with a measured gain. Everything goes
 * through the real app functions (recordAttempt, placement, coach), only the clock is moved back.
 * Today has no session yet, so the demo starts with "Start today's session".
 *
 * Accounts (Phase 10, local demo only; see docs/DEMO.md): the learner, and a teacher whose class holds the
 * learner and three classmates with one finished class reading (including leaving the app).
 */
import { rmSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { createDb, type Db } from "../src/db/client";
import { checkPracticeItem, continueSession, getSession, sessionView, startSession, submitTimed } from "../src/db/coach";
import { getPassageBySlug } from "../src/db/content";
import { runMigrations } from "../src/db/migrate";
import { activePlacement, startPlacement, submitPlacementStep } from "../src/db/placement";
import { closeAssignment, createClass, joinClass, recordHeartbeat, setHomework, startAssignment, startHomework, submitAssignment } from "../src/db/classes";
import { recordAttempt } from "../src/db/practice";
import { createAuth } from "../src/lib/auth/auth";
import { classAssignments, coachSessions, users } from "../src/db/schema";
import { seed } from "../src/db/seed";
import { addToDeck } from "../src/db/vocab";
import { mulberry32 } from "../src/lib/lessons/progress";
import { answerKey } from "../src/lib/practice/grading";
import type { ItemResponse, Responses } from "../src/lib/practice/types";

const url = process.argv.includes("--db") ? process.argv[process.argv.indexOf("--db") + 1] : "file:data/demo.db";
const DAY = 24 * 60 * 60 * 1000;
/** Local demo accounts only (data/demo.db is recreated by this script). */
export const DEMO_PASSWORD = "demo-password-1";
let USER = "";
const rand = mulberry32(2026);

/** A wrong answer in the style of a real learner: NOT GIVEN statements answered FALSE. */
function wrongFor(r: ItemResponse | undefined): ItemResponse {
  if (Array.isArray(r)) return r.map((x) => (x === "A" ? "B" : "A"));
  if (r === "NOT_GIVEN") return "FALSE";
  if (r === "TRUE" || r === "YES") return "NOT_GIVEN";
  if (r === "FALSE") return "TRUE";
  if (r === "NO") return "YES";
  if (typeof r === "string" && /^[A-Z]$/.test(r)) return r === "A" ? "B" : "A";
  if (typeof r === "string" && /^[ivx]+$/.test(r)) return r === "i" ? "ii" : "i";
  return "not sure";
}

/** Skill of the simulated learner: NOT GIVEN is the weak spot; everything grows a little each day. */
function chance(correct: ItemResponse | undefined, day: number): number {
  const growth = Math.max(0, Math.min(0.3, day * 0.025));
  if (correct === "NOT_GIVEN") return 0.15 + growth;
  return 0.68 + growth * 0.5;
}

/** `handicap` lowers the chance (the placement test reaches above the learner's level). */
const answerWith = (correct: ItemResponse | undefined, day: number, handicap = 0) =>
  rand() < chance(correct, day) - handicap ? correct! : wrongFor(correct);
const why = "The passage talks about this topic but never says this exact thing.";

/** Moves every row created after `marks` back to `daysAgo` days before now (timestamps are in seconds). */
async function backdate(db: Db, marks: Record<string, number>, daysAgo: number) {
  const s = Math.round((daysAgo * DAY) / 1000);
  const cols: Record<string, string[]> = {
    answers: ["created_at"],
    attempts: ["started_at", "finished_at"],
    error_logs: ["created_at", "next_review_at"],
    placement_tests: ["started_at", "finished_at"],
  };
  for (const [table, list] of Object.entries(cols))
    for (const c of list) await db.run(sql.raw(`UPDATE ${table} SET ${c} = ${c} - ${s} WHERE id > ${marks[table] ?? 0} AND ${c} IS NOT NULL`));
}

async function marks(db: Db): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const t of ["answers", "attempts", "error_logs", "placement_tests"]) {
    const r = await db.all<{ m: number | null }>(sql.raw(`SELECT MAX(id) AS m FROM ${t}`));
    out[t] = r[0]?.m ?? 0;
  }
  return out;
}

async function placement(db: Db) {
  let test = await startPlacement(db, USER, 7);
  for (let step = 0; step < 8 && test; step++) {
    const cur = test.current!;
    const p = (await getPassageBySlug(db, cur.slug))!;
    const key = answerKey(p);
    const responses: Responses = {};
    for (const i of p.questionGroups[cur.groupIndex].items) responses[i.number] = answerWith(key[i.number], 0, 0.2);
    const out = await submitPlacementStep(db, USER, { testId: test.id, slug: cur.slug, groupIndex: cur.groupIndex, responses, confidence: {}, timeMs: {} });
    if (out.done) return out.result;
    test = (await activePlacement(db, USER))!;
  }
  throw new Error("Placement did not finish");
}

async function practisePassage(db: Db, slug: string, day: number, userId = USER) {
  const p = (await getPassageBySlug(db, slug))!;
  const key = answerKey(p);
  const responses: Responses = {};
  for (const n of Object.keys(key).map(Number)) responses[n] = answerWith(key[n], day);
  await recordAttempt(db, userId, { slug, responses, confidence: {}, timeMs: {}, startedAt: Date.now() - 18 * 60_000 });
}

/** Runs one coached session the way a learner would, `day` days into the two weeks. */
async function coached(db: Db, now: Date, day: number) {
  let row = await startSession(db, USER, now, 100 + day);
  row = await continueSession(db, USER, row.id, "diagnose", now);
  if (row.stage === "teach") row = await continueSession(db, USER, row.id, "teach", now);
  while ((row = await getSession(db, USER, row.id)).stage === "practice") {
    const v = await sessionView(db, USER, row, now);
    const full = (await getPassageBySlug(db, v.practice!.material.passage.slug))!;
    const key = answerKey(full);
    for (const item of v.practice!.material.group.items) {
      const response = answerWith(key[item.number], day + 2);
      await checkPracticeItem(db, USER, row.id, { number: item.number, response, justification: response === "NOT_GIVEN" ? why : undefined }, now);
    }
  }
  if (row.stage === "transfer" || row.stage === "checkpoint") {
    const v = await sessionView(db, USER, row, now);
    const full = (await getPassageBySlug(db, v.timed!.passage.slug))!;
    const key = answerKey(full);
    const responses: Responses = {};
    for (const n of Object.keys(key).map(Number)) responses[n] = answerWith(key[n], day, row.stage === "checkpoint" ? 0.12 : 0.05);
    ({ row } = await submitTimed(db, USER, row.id, { responses, confidence: {}, timeMs: {} }, new Date(now.getTime() + 19 * 60_000)));
  }
  if (row.stage === "review") row = await continueSession(db, USER, row.id, "review", now);
  return row;
}

async function main() {
  if (url.startsWith("file:")) rmSync(url.slice(5), { force: true });
  const db = createDb(url);
  await runMigrations(db);
  await seed(db, { includeBank: true });
  const auth = createAuth(db);
  const account = (name: string, email: string, role: "student" | "teacher") =>
    auth.api.signUpEmail({ body: { name, email, password: DEMO_PASSWORD, role } }).then((r) => r.user.id);
  USER = await account("Demo learner", "learner@demo.test", "student");
  await db.update(users).set({ targetBand: 7 }).where(sql`id = ${USER}`);

  const today = new Date();
  today.setHours(9, 0, 0, 0);
  const at = (daysAgo: number, hour = 18) => new Date(today.getTime() - daysAgo * DAY + (hour - 9) * 3_600_000);

  // Day 0 (14 days ago): placement test and two practice passages with mistakes.
  let m = await marks(db);
  const result = await placement(db);
  const level = result.level;
  const passages = await db.all<{ slug: string; difficulty: number }>(sql`SELECT slug, difficulty FROM passages WHERE status = 'approved' ORDER BY difficulty`);
  // Practice passages at the level that have NOT GIVEN statements (where this learner slips).
  const atLevel: string[] = [];
  for (const p of passages.filter((x) => x.difficulty === level)) {
    const full = (await getPassageBySlug(db, p.slug))!;
    if (full.questionGroups.some((g) => g.type === "true_false_not_given" && g.items.some((i) => "answer" in i && i.answer === "NOT_GIVEN"))) atLevel.push(p.slug);
  }
  for (const slug of atLevel.slice(0, 3)) await practisePassage(db, slug, 0);
  // Words met while reading: three cards from the first passage.
  const first = (await getPassageBySlug(db, atLevel[0]))!;
  for (const para of first.paragraphs.slice(0, 3)) {
    const word = [...para.text.matchAll(/[a-z]{9,}/g)][0];
    if (!word) continue;
    try {
      await addToDeck(db, USER, { slug: first.slug, paragraph: para.label, offset: word.index! }, at(14));
    } catch {
      /* not in the dictionary: skip */
    }
  }
  await backdate(db, m, 14);

  // Daily sessions and two weekly checkpoints (the coach decides which kind is due).
  const plan = [13, 12, 11, 10, 8, 7, 5, 4, 2, 1];
  for (const daysAgo of plan) {
    m = await marks(db);
    const row = await coached(db, at(daysAgo), 14 - daysAgo);
    await backdate(db, m, daysAgo);
    const v = await sessionView(db, USER, row);
    const s = v.summary;
    const line = s?.kind === "checkpoint" ? `checkpoint ${s.checkpoint!.correct}/${s.checkpoint!.total} · ${s.checkpoint!.trend}` : s?.session?.lines[0];
    console.log(`${daysAgo} days ago · ${row.kind} · ${v.target?.label ?? "all types"} · ${line ?? row.status}`);
  }

  await demoClass(db, account, atLevel);
  // Coach sessions run on a simulated clock but finish on the real one, so a few timed attempts look hours long.
  // Give them the length they were meant to have (19 minutes, as submitted above).
  await db.run(sql`UPDATE attempts SET finished_at = started_at + 19 * 60 WHERE finished_at - started_at > 3600`);

  const done = await db.select().from(coachSessions);
  console.log(`\nDemo learner ready in ${url}: placed at Band ${result.band} (path level ${level}), ${done.length} sessions.`);
  console.log(`Run it: npm run build, then DATABASE_URL=${url} npx next start -p 3300 (or the web-demo launch config).`);
  db.$client.close();
}

/** Teacher view for the demo: one class, four students, one finished class reading with live signals. */
async function demoClass(db: Db, account: (name: string, email: string, role: "student" | "teacher") => Promise<string>, slugs: string[]) {
  const teacher = await account("Ms Demo", "teacher@demo.test", "teacher");
  const c = await createClass(db, teacher, "IELTS Prep – Demo class");
  const mates = [
    { id: await account("Daniel", "deniz@demo.test", "student"), skill: 3 },
    { id: await account("Olivia", "elif@demo.test", "student"), skill: 10 },
    { id: await account("Jack", "mert@demo.test", "student"), skill: 6 },
  ];
  for (const s of [{ id: USER }, ...mates]) await joinClass(db, s.id, c.code);
  // Classmates' own practice gives the teacher a skill picture for each of them.
  for (const m of mates) for (const slug of slugs.slice(0, 2)) await practisePassage(db, slug, m.skill, m.id);

  const slug = slugs[slugs.length - 1] ?? slugs[0];
  const { id } = await startAssignment(db, teacher, { classId: c.id, slug, minutes: 20 });
  const p = (await getPassageBySlug(db, slug))!;
  const key = answerKey(p);
  const numbers = Object.keys(key).map(Number);
  const start = Date.now();
  const at = (s: number) => new Date(start + s * 1000);
  for (const [i, s] of [{ id: USER, skill: 8 }, ...mates].entries()) {
    const away = i === 2; // Olivia leaves the app twice; Jack loses focus once (shown as a flag only).
    for (let q = 0; q < numbers.length; q += 3)
      await recordHeartbeat(db, s.id, id, { currentQuestion: numbers[q], answered: q, presence: "active" }, at(q * 40));
    if (away) {
      await recordHeartbeat(db, s.id, id, { currentQuestion: numbers[4], answered: 4, presence: "away" }, at(200));
      await recordHeartbeat(db, s.id, id, { currentQuestion: numbers[4], answered: 4, presence: "active" }, at(245));
      await recordHeartbeat(db, s.id, id, { currentQuestion: numbers[8], answered: 8, presence: "away" }, at(420));
      await recordHeartbeat(db, s.id, id, { currentQuestion: numbers[8], answered: 8, presence: "active" }, at(480));
    }
    if (i === 3) {
      await recordHeartbeat(db, s.id, id, { currentQuestion: numbers[5], answered: 5, presence: "unfocused" }, at(300));
      await recordHeartbeat(db, s.id, id, { currentQuestion: numbers[5], answered: 5, presence: "active" }, at(306));
    }
    const responses: Responses = {};
    for (const n of numbers) responses[n] = answerWith(key[n], s.skill);
    await submitAssignment(db, s.id, id, { responses, confidence: {}, timeMs: {} });
  }
  await closeAssignment(db, teacher, id);

  // Homework (feature 31). Last week's: the demo learner, Daniel and Olivia did it, Jack missed it.
  const hwSlug = (n: number) => slugs[Math.max(0, slugs.length - 1 - n)] ?? slugs[0];
  const doHomework = async (hwId: number, hwPassage: string, students: { id: string; skill: number }[]) => {
    const hp = (await getPassageBySlug(db, hwPassage))!;
    const hkey = answerKey(hp);
    for (const s of students) {
      await startHomework(db, s.id, hwId);
      const responses: Responses = {};
      for (const n of Object.keys(hkey).map(Number)) responses[n] = answerWith(hkey[n], s.skill);
      await submitAssignment(db, s.id, hwId, { responses, confidence: {}, timeMs: {} });
    }
  };
  const past = await setHomework(db, teacher, { classId: c.id, slug: hwSlug(1), minutes: 20, dueAt: Date.now() + 60 * 60_000 });
  if (!past.ok) throw new Error(past.error);
  await doHomework(past.id, hwSlug(1), [{ id: USER, skill: 7 }, mates[0], mates[1]]);
  const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000);
  await db
    .update(classAssignments)
    .set({ startedAt: new Date(twoDaysAgo.getTime() - 3 * 86_400_000), dueAt: twoDaysAgo, closedAt: twoDaysAgo, status: "closed" })
    .where(eq(classAssignments.id, past.id));
  // This week's, due in 5 days: the classmates have done it, the demo learner still has it to do.
  const open = await setHomework(db, teacher, { classId: c.id, slug: hwSlug(2), minutes: 20, dueAt: Date.now() + 5 * 86_400_000 });
  if (!open.ok) throw new Error(open.error);
  await doHomework(open.id, hwSlug(2), mates);
  console.log(`Teacher demo: class "${c.name}" (code ${c.code}), 4 students, 1 class reading, 2 homework (1 open, Jack missed 1).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
