/**
 * A full sample class for trying the teacher view: one teacher, many students, three weeks of activity.
 * ADDS to an existing database (nothing is deleted), so it can run against the live one.
 *
 *   npx tsx scripts/seed-sample-class.ts --db file:data/x.db
 *   DATABASE_URL=libsql://... DATABASE_AUTH_TOKEN=... npx tsx scripts/seed-sample-class.ts
 *
 * Every action goes through the real app functions (placement, practice, coach, vocab, class readings,
 * homework); only the clock is moved back afterwards, and only for rows of the accounts made here.
 * Accounts use a fresh `@sample.test` suffix per run, so running it twice makes a second class.
 */
import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { createDb, type Db } from "../src/db/client";
import { checkPracticeItem, continueSession, getSession, sessionView, startSession, submitTimed } from "../src/db/coach";
import { getPassageBySlug } from "../src/db/content";
import { activePlacement, startPlacement, submitPlacementStep } from "../src/db/placement";
import { createClass, joinClass, recordHeartbeat, setHomework, startAssignment, startHomework, submitAssignment } from "../src/db/classes";
import { recordAttempt } from "../src/db/practice";
import { addToDeck, dueCards, gradeCard } from "../src/db/vocab";
import { createAuth } from "../src/lib/auth/auth";
import { classAssignments, users } from "../src/db/schema";
import { mulberry32 } from "../src/lib/lessons/progress";
import { answerKey } from "../src/lib/practice/grading";
import type { ItemResponse, Responses } from "../src/lib/practice/types";

const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const url = arg("--db") ?? process.env.DATABASE_URL;
if (!url) throw new Error("Give --db or DATABASE_URL");
const DAY = 86_400_000;
const rand = mulberry32(Number(arg("--seed") ?? 1903));
const tag = randomBytes(2).toString("hex");
const PASSWORD = arg("--password") ?? `Sinif-${randomBytes(3).toString("hex")}`;

type Student = {
  name: string;
  /** Base accuracy on easy-for-them questions. */
  base: number;
  /** Question types this student keeps missing. */
  weak: string[];
  /** Accuracy gained per active day. */
  growth: number;
  /** Days ago this student practised (empty = signed up and did little). */
  days: number[];
  coached: boolean;
  id?: string;
  level?: number;
};

const every = (from: number, to: number, step: number) => Array.from({ length: Math.floor((from - to) / step) + 1 }, (_, i) => from - i * step);

const STUDENTS: Student[] = [
  { name: "Aysel Mammadova", base: 0.82, weak: ["matching_headings"], growth: 0.006, days: every(20, 0, 1), coached: true },
  { name: "Murad Aliyev", base: 0.6, weak: ["true_false_not_given", "yes_no_not_given"], growth: 0.015, days: every(20, 1, 2), coached: true },
  { name: "Leyla Huseynova", base: 0.7, weak: ["sentence_completion", "summary_completion"], growth: 0.01, days: every(19, 0, 2), coached: true },
  { name: "Elvin Guliyev", base: 0.55, weak: ["matching_headings", "matching_information"], growth: 0.004, days: [20, 18, 15, 13, 8], coached: false },
  { name: "Nigar Rzayeva", base: 0.75, weak: ["multiple_choice"], growth: 0.01, days: every(20, 0, 3), coached: true },
  { name: "Kamran Ismayilov", base: 0.48, weak: ["true_false_not_given", "matching_headings"], growth: 0.012, days: every(14, 0, 2), coached: false },
  { name: "Gunay Abbasova", base: 0.66, weak: ["yes_no_not_given"], growth: 0.008, days: [20, 19, 17, 6, 5, 3, 1], coached: true },
  { name: "Rashad Karimov", base: 0.58, weak: ["summary_completion", "note_completion"], growth: 0.002, days: [19, 16, 12], coached: false },
  { name: "Zahra Najafova", base: 0.86, weak: ["matching_information"], growth: 0.004, days: every(20, 0, 2), coached: true },
  { name: "Tural Hasanli", base: 0.62, weak: ["multiple_choice", "true_false_not_given"], growth: 0.011, days: every(18, 2, 4), coached: false },
  { name: "Sabina Jafarli", base: 0.71, weak: ["matching_headings"], growth: 0.009, days: every(10, 0, 1), coached: true },
  { name: "Orkhan Babayev", base: 0.45, weak: ["true_false_not_given", "sentence_completion"], growth: 0.006, days: [17], coached: false },
  { name: "Fidan Mehdiyeva", base: 0.68, weak: ["note_completion"], growth: 0.012, days: every(20, 4, 4), coached: false },
  { name: "Ilkin Safarov", base: 0.52, weak: ["yes_no_not_given", "matching_information"], growth: 0.014, days: every(16, 0, 2), coached: true },
];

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

/** Answers every question of a passage as this student would on `day` (days into the three weeks). */
async function respond(db: Db, slug: string, s: Student, day: number, handicap = 0, only?: number[]): Promise<Responses> {
  const p = (await getPassageBySlug(db, slug))!;
  const key = answerKey(p);
  const typeOf = new Map<number, string>();
  for (const g of p.questionGroups) for (const i of g.items) typeOf.set(i.number, g.type);
  const out: Responses = {};
  for (const n of only ?? Object.keys(key).map(Number)) {
    const weak = s.weak.includes(typeOf.get(n) ?? "");
    const chance = Math.min(0.97, (weak ? s.base - 0.3 : s.base) + s.growth * day - handicap);
    out[n] = rand() < chance ? key[n] : wrongFor(key[n]);
  }
  return out;
}

// ---------- Moving the clock back (only rows of the given users) ----------

const TABLES: Record<string, { cols: string[]; owner: string }> = {
  attempts: { cols: ["started_at", "finished_at"], owner: "user_id" },
  answers: { cols: ["created_at"], owner: "attempt_id IN (SELECT id FROM attempts WHERE user_id IN (%))" },
  error_logs: { cols: ["created_at", "next_review_at"], owner: "user_id" },
  placement_tests: { cols: ["started_at", "finished_at"], owner: "user_id" },
  vocab_cards: { cols: ["created_at", "due"], owner: "user_id" },
};

async function marks(db: Db) {
  const out: Record<string, number> = {};
  for (const t of Object.keys(TABLES)) out[t] = (await db.all<{ m: number | null }>(sql.raw(`SELECT MAX(id) AS m FROM ${t}`)))[0]?.m ?? 0;
  return out;
}

async function backdate(db: Db, from: Record<string, number>, ids: string[], ms: number) {
  const s = Math.round(ms / 1000);
  const list = ids.map((i) => `'${i.replace(/'/g, "")}'`).join(",");
  for (const [t, { cols, owner }] of Object.entries(TABLES)) {
    const who = owner.includes("%") ? owner.replace("%", list) : `${owner} IN (${list})`;
    for (const c of cols) await db.run(sql.raw(`UPDATE ${t} SET ${c} = ${c} - ${s} WHERE id > ${from[t]} AND ${c} IS NOT NULL AND ${who}`));
  }
}

// ---------- Student activities ----------

async function placement(db: Db, s: Student) {
  let test = await startPlacement(db, s.id!, 7);
  for (let step = 0; step < 10 && test; step++) {
    const cur = test.current!;
    const p = (await getPassageBySlug(db, cur.slug))!;
    const responses = await respond(db, cur.slug, s, 0, 0.1, p.questionGroups[cur.groupIndex].items.map((i) => i.number));
    const out = await submitPlacementStep(db, s.id!, { testId: test.id, slug: cur.slug, groupIndex: cur.groupIndex, responses, confidence: {}, timeMs: {} });
    if (out.done) return out.result;
    test = (await activePlacement(db, s.id!))!;
  }
  throw new Error("Placement did not finish");
}

async function coached(db: Db, s: Student, now: Date, day: number) {
  let row = await startSession(db, s.id!, now, Math.floor(rand() * 1e9));
  row = await continueSession(db, s.id!, row.id, "diagnose", now);
  if (row.stage === "teach") row = await continueSession(db, s.id!, row.id, "teach", now);
  while ((row = await getSession(db, s.id!, row.id)).stage === "practice") {
    const v = await sessionView(db, s.id!, row, now);
    const slug = v.practice!.material.passage.slug;
    const items = v.practice!.material.group.items.map((i) => i.number);
    const r = await respond(db, slug, s, day + 2, 0, items);
    for (const n of items)
      await checkPracticeItem(db, s.id!, row.id, { number: n, response: r[n], justification: r[n] === "NOT_GIVEN" ? "The passage never says this." : undefined }, now);
  }
  if (row.stage === "transfer" || row.stage === "checkpoint") {
    const v = await sessionView(db, s.id!, row, now);
    const responses = await respond(db, v.timed!.passage.slug, s, day, row.stage === "checkpoint" ? 0.08 : 0.03);
    ({ row } = await submitTimed(db, s.id!, row.id, { responses, confidence: {}, timeMs: {} }, new Date(now.getTime() + 19 * 60_000)));
  }
  if (row.stage === "review") row = await continueSession(db, s.id!, row.id, "review", now);
  return row;
}

async function main() {
  const db = createDb(url);
  const auth = createAuth(db);
  const account = (name: string, email: string, role: "student" | "teacher") =>
    auth.api.signUpEmail({ body: { name, email, password: PASSWORD, role } }).then((r) => r.user.id);

  const passages = await db.all<{ slug: string; difficulty: number }>(sql`SELECT slug, difficulty FROM passages WHERE status = 'approved' AND owner_user_id IS NULL ORDER BY difficulty, id`);
  const byLevel = (lvl: number) => {
    const at = passages.filter((p) => Math.abs(p.difficulty - lvl) <= 1);
    return at.length ? at : passages;
  };
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];

  const teacherEmail = `teacher-${tag}@sample.test`;
  const teacher = await account("Ms Leyla Aydın", teacherEmail, "teacher");
  const cls = await createClass(db, teacher, "IELTS Reading – Group B");
  console.log(`Teacher ${teacherEmail}, class ${cls.name} (code ${cls.code})`);

  const today = new Date();
  today.setHours(9, 0, 0, 0);
  const at = (daysAgo: number, hour: number) => new Date(today.getTime() - daysAgo * DAY + (hour - 9) * 3_600_000);

  for (const [i, s] of STUDENTS.entries()) {
    const first = s.name.split(" ")[0].toLowerCase();
    s.id = await account(s.name, `${first}-${tag}@sample.test`, "student");
    await db.update(users).set({ targetBand: s.base > 0.7 ? 7.5 : 6.5 }).where(eq(users.id, s.id));
    await joinClass(db, s.id, cls.code);
    const days = [...s.days].sort((a, b) => b - a);
    if (!days.length) continue;

    // First day: placement test, one practice passage, a few words saved while reading.
    let m = await marks(db);
    const res = await placement(db, s);
    s.level = res.level;
    const pool = byLevel(res.level);
    const firstSlug = pick(pool).slug;
    await recordAttempt(db, s.id, { slug: firstSlug, responses: await respond(db, firstSlug, s, 0), confidence: {}, timeMs: {}, startedAt: Date.now() - 20 * 60_000 });
    const fp = (await getPassageBySlug(db, firstSlug))!;
    for (const para of fp.paragraphs.slice(0, 5)) {
      const w = [...para.text.matchAll(/[a-z]{8,}/g)][Math.floor(rand() * 3)];
      if (!w) continue;
      try {
        await addToDeck(db, s.id, { slug: fp.slug, paragraph: para.label, offset: w.index! });
      } catch {
        /* not in the dictionary */
      }
    }
    await backdate(db, m, [s.id], days[0] * DAY - 8 * 3_600_000);

    // Later days: coached sessions (if this student uses the coach) or free practice, plus vocab reviews.
    for (const d of days.slice(1)) {
      const day = days[0] - d;
      const hour = 15 + Math.floor(rand() * 7);
      if (s.coached) {
        // The coach keeps its own clock, but the attempts it records are stamped now: move those back too.
        m = await marks(db);
        await coached(db, s, at(d, hour), day);
        await backdate(db, m, [s.id], Date.now() - at(d, hour).getTime());
      } else {
        m = await marks(db);
        const slug = pick(pool).slug;
        await recordAttempt(db, s.id, { slug, responses: await respond(db, slug, s, day), confidence: {}, timeMs: {}, startedAt: Date.now() - (14 + rand() * 10) * 60_000 });
        await backdate(db, m, [s.id], d * DAY - (hour - 9) * 3_600_000);
      }
      if (rand() < 0.5) for (const c of await dueCards(db, s.id, at(d, hour), 6)) await gradeCard(db, s.id, c.id, rand() < s.base ? 3 : 1, at(d, hour));
    }
    console.log(`${i + 1}/${STUDENTS.length} ${s.name}: Band ${res.band}, ${days.length} active days${s.coached ? ", coached" : ""}`);
  }
  // Coached timed readings run on the simulated clock but finish on the real one: give them their real length.
  const ids = STUDENTS.map((s) => s.id!);
  await db.run(sql`UPDATE attempts SET finished_at = started_at + 19 * 60 WHERE (finished_at - started_at > 3600 OR finished_at < started_at) AND user_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`);

  await classWork(db, teacher, cls.id, pick, byLevel);
  console.log(`\nDone. Teacher login: ${teacherEmail} / ${PASSWORD}`);
  console.log(`Students: <firstname>-${tag}@sample.test, same password.`);
  db.$client.close();
}

/** Shifts one class reading or homework (and everything students did in it) `ms` into the past. */
async function shiftAssignment(db: Db, id: number, ms: number, ids: string[], m: Record<string, number>) {
  const s = Math.round(ms / 1000);
  await backdate(db, m, ids, ms);
  for (const c of ["started_at", "closed_at", "due_at"]) await db.run(sql.raw(`UPDATE class_assignments SET ${c} = ${c} - ${s} WHERE id = ${id} AND ${c} IS NOT NULL`));
  for (const c of ["question_since", "presence_since", "last_seen_at", "started_at", "submitted_at"])
    await db.run(sql.raw(`UPDATE assignment_progress SET ${c} = ${c} - ${s} WHERE assignment_id = ${id} AND ${c} IS NOT NULL`));
  await db.run(sql.raw(`UPDATE assignment_events SET started_at = started_at - ${s} WHERE assignment_id = ${id}`));
}

async function classWork(db: Db, teacher: string, classId: number, pick: <T>(xs: T[]) => T, byLevel: (l: number) => { slug: string }[]) {
  const ids = STUDENTS.map((s) => s.id!);
  const active = STUDENTS.filter((s) => s.days.length > 2);

  // Two live class readings (12 and 5 days ago) with heartbeats; a few students leave the app.
  for (const [k, daysAgo] of [12, 5].entries()) {
    const slug = pick(byLevel(4)).slug;
    const m = await marks(db);
    const { id } = await startAssignment(db, teacher, { classId, slug, minutes: 30 });
    const key = answerKey((await getPassageBySlug(db, slug))!);
    const nums = Object.keys(key).map(Number);
    // Heartbeats need a running clock: start the reading 25 minutes ago, students submit "now".
    const t0 = Date.now() - 25 * 60_000;
    await db.update(classAssignments).set({ startedAt: new Date(t0) }).where(eq(classAssignments.id, id));
    const t = (sec: number) => new Date(t0 + sec * 1000);
    const present = STUDENTS.filter((s) => s.days.length > 1 && rand() < 0.9);
    for (const [j, s] of present.entries()) {
      for (let q = 0; q < nums.length; q += 2) await recordHeartbeat(db, s.id!, id, { currentQuestion: nums[q], answered: q, presence: "active" }, t(q * 45 + j));
      if ((j + k) % 5 === 0) {
        await recordHeartbeat(db, s.id!, id, { currentQuestion: nums[3], answered: 3, presence: "away" }, t(700));
        await recordHeartbeat(db, s.id!, id, { currentQuestion: nums[3], answered: 3, presence: "active" }, t(760));
      }
      if ((j + k) % 4 === 1) {
        await recordHeartbeat(db, s.id!, id, { currentQuestion: nums[6], answered: 6, presence: "unfocused" }, t(820));
        await recordHeartbeat(db, s.id!, id, { currentQuestion: nums[6], answered: 6, presence: "active" }, t(828));
      }
      const day = Math.max(0, (s.days[0] ?? 0) - daysAgo);
      await submitAssignment(db, s.id!, id, { responses: await respond(db, slug, s, day), confidence: {}, timeMs: {} });
    }
    await db.update(classAssignments).set({ status: "closed", closedAt: new Date() }).where(eq(classAssignments.id, id));
    await shiftAssignment(db, id, daysAgo * DAY - 2 * 3_600_000, ids, m);
  }

  // Homework: two past ones (some missed), one open now (done / started / to do).
  const homework = async (setDaysAgo: number, dueInDays: number, doers: Student[], starters: Student[]) => {
    const slug = pick(byLevel(4)).slug;
    const m = await marks(db);
    const r = await setHomework(db, teacher, { classId, slug, minutes: 25, dueAt: Date.now() + Math.max(1, dueInDays + setDaysAgo) * DAY });
    if (!r.ok) throw new Error(r.error);
    for (const s of doers) {
      await startHomework(db, s.id!, r.id);
      await submitAssignment(db, s.id!, r.id, { responses: await respond(db, slug, s, 10), confidence: {}, timeMs: {} });
    }
    if (setDaysAgo > 0) await shiftAssignment(db, r.id, setDaysAgo * DAY, ids, m);
    // Started a few minutes ago and still reading: shown as "in progress".
    for (const s of starters) await startHomework(db, s.id!, r.id, new Date(Date.now() - 6 * 60_000));
    if (dueInDays < 0) await db.update(classAssignments).set({ status: "closed", closedAt: sql`due_at` }).where(eq(classAssignments.id, r.id));
    return r.id;
  };
  const some = (p: number) => active.filter(() => rand() < p);
  await homework(16, -10, some(0.85), []);
  await homework(8, -2, some(0.75), []);
  const done = some(0.55);
  await homework(2, 3, done, active.filter((s) => !done.includes(s)).slice(0, 3));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
