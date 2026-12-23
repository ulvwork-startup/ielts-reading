import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { beesInTheCity } from "@/content/seed/bees-in-the-city";
import { setPassword } from "@/lib/auth/admin";
import { createAuth, type Auth } from "@/lib/auth/auth";
import { LEGACY_USER_ID } from "./accounts";
import {
  answerKeyLocked,
  classAnalytics,
  closeExpiredAssignments,
  listTeacherClasses,
  ClassAccessError,
  closeAssignment,
  createClass,
  getStudentAssignment,
  joinClass,
  liveView,
  passageLocked,
  pendingAssignments,
  recordHeartbeat,
  setHomework,
  startAssignment,
  startHomework,
  studentClassResults,
  studentReport,
  submitAssignment,
  SUBMIT_GRACE_MS,
  weeklySummary,
} from "./classes";
import { createDb, type Db } from "./client";
import { runMigrations } from "./migrate";
import { recordAttempt } from "./practice";
import { attempts, classAssignments, passages, users } from "./schema";
import { seed } from "./seed";

let dir: string;
let db: Db;
let auth: Auth;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "ielts-classes-test-"));
  db = createDb(`file:${path.join(dir, "test.db").replace(/\\/g, "/")}`);
  await runMigrations(db);
  await seed(db);
  auth = createAuth(db);
});

afterAll(() => {
  db.$client.close();
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch {
    /* temp folder only */
  }
});

async function signUp(name: string, role: "student" | "teacher") {
  const res = await auth.api.signUpEmail({
    body: { name, email: `${name.toLowerCase()}@example.test`, password: "test-password-1", role },
  });
  return res.user.id;
}

const SLUG = beesInTheCity.slug;
const t0 = new Date("2026-12-04T10:00:00Z").getTime();

describe("accounts", () => {
  it("the first student account takes over the legacy local learner; a teacher does not", async () => {
    await db.insert(users).values({ id: LEGACY_USER_ID, displayName: "Learner", level: 5.5, targetBand: 7 });
    await recordAttempt(db, LEGACY_USER_ID, { slug: SLUG, responses: { 1: "TRUE" }, confidence: {}, timeMs: {}, startedAt: Date.now() });

    const teacher = await signUp("Teacher1", "teacher");
    expect((await db.select().from(users).where(eq(users.id, LEGACY_USER_ID))).length).toBe(1);

    const student = await signUp("Ada", "student");
    expect(await db.select().from(users).where(eq(users.id, LEGACY_USER_ID))).toEqual([]);
    const [me] = await db.select().from(users).where(eq(users.id, student));
    expect(me).toMatchObject({ level: 5.5, targetBand: 7, role: "student", displayName: "Ada" });
    expect((await db.select().from(attempts).where(eq(attempts.userId, student))).length).toBe(1);
    expect((await db.select().from(attempts).where(eq(attempts.userId, teacher))).length).toBe(0);
  });

  it("signs in with the right password only; set-password replaces it", async () => {
    await signUp("Pia", "student");
    const signIn = (password: string) => auth.api.signInEmail({ body: { email: "pia@example.test", password } });
    await expect(signIn("test-password-1")).resolves.toMatchObject({ user: { name: "Pia" } });
    await expect(signIn("wrong-password-1")).rejects.toThrow();
    // Email is matched case-insensitively.
    await expect(auth.api.signInEmail({ body: { email: "PIA@example.test", password: "test-password-1" } })).resolves.toBeTruthy();
    await expect(setPassword(auth, db, "pia@example.test", "short")).rejects.toThrow();
    await expect(setPassword(auth, db, "nobody@example.test", "long-enough-1")).rejects.toThrow();
    await setPassword(auth, db, " Pia@example.test ", "brand-new-pass-1");
    await expect(signIn("test-password-1")).rejects.toThrow();
    await expect(signIn("brand-new-pass-1")).resolves.toMatchObject({ user: { name: "Pia" } });
  });

  it("rejects an unknown role", async () => {
    await expect(
      auth.api.signUpEmail({ body: { name: "Mallory", email: "mallory@example.test", password: "test-password-1", role: "admin" } }),
    ).rejects.toThrow();
  });
});

describe("classes", () => {
  let teacher: string;
  let other: string;
  let ali: string;
  let bea: string;
  let outsider: string;
  let classId: number;
  let assignmentId: number;

  beforeAll(async () => {
    teacher = await signUp("Teacher2", "teacher");
    other = await signUp("Teacher3", "teacher");
    ali = await signUp("Ali", "student");
    bea = await signUp("Bea", "student");
    outsider = await signUp("Cem", "student");
  });

  it("a teacher creates a class and students join with its code", async () => {
    await expect(createClass(db, ali, "Not mine")).rejects.toBeInstanceOf(ClassAccessError);
    const c = await createClass(db, teacher, "  Monday B2  ");
    classId = c.id;
    expect(c.name).toBe("Monday B2");
    const typed = `${c.code.slice(0, 3).toLowerCase()} ${c.code.slice(3)}`;
    expect(await joinClass(db, ali, typed)).toMatchObject({ ok: true, classId });
    expect(await joinClass(db, bea, c.code)).toMatchObject({ ok: true });
    expect(await joinClass(db, bea, c.code)).toMatchObject({ ok: true }); // joining twice is harmless
    expect(await joinClass(db, other, c.code)).toMatchObject({ ok: false });
    expect(await joinClass(db, outsider, "ZZZZZZ")).toMatchObject({ ok: false });
  });

  it("only the owner can start a reading; members see it, others don't", async () => {
    await expect(startAssignment(db, other, { classId, slug: SLUG, minutes: 20 })).rejects.toBeInstanceOf(ClassAccessError);
    ({ id: assignmentId } = await startAssignment(db, teacher, { classId, slug: SLUG, minutes: 20 }));
    expect((await pendingAssignments(db, ali)).map((a) => a.id)).toEqual([assignmentId]);
    expect(await pendingAssignments(db, outsider)).toEqual([]);
    expect(await getStudentAssignment(db, outsider, assignmentId)).toBeNull();
    expect(await liveView(db, other, assignmentId)).toBeNull();
    expect(await liveView(db, ali, assignmentId)).toBeNull();
    expect(await classAnalytics(db, other, classId)).toBeNull();
  });

  it("tracks the current question, leaving the app and focus losses", async () => {
    expect(await recordHeartbeat(db, outsider, assignmentId, { currentQuestion: 1, answered: 0, presence: "active" })).toBe(false);
    const at = (s: number) => new Date(t0 + s * 1000);
    await recordHeartbeat(db, ali, assignmentId, { currentQuestion: 2, answered: 1, presence: "active" }, at(0));
    await recordHeartbeat(db, ali, assignmentId, { currentQuestion: 3, answered: 2, presence: "active" }, at(10));
    await recordHeartbeat(db, ali, assignmentId, { currentQuestion: 3, answered: 2, presence: "away" }, at(20));
    let v = (await liveView(db, teacher, assignmentId, t0 + 50_000))!;
    let row = v.students.find((s) => s.userId === ali)!;
    expect(row).toMatchObject({ status: "away", currentQuestion: 3, answered: 2, leftCount: 1, leftMs: 30_000 });
    expect(v.events[0]).toMatchObject({ userId: ali, kind: "left", question: 3, durationMs: null });

    await recordHeartbeat(db, ali, assignmentId, { currentQuestion: 3, answered: 2, presence: "active" }, at(60));
    await recordHeartbeat(db, ali, assignmentId, { currentQuestion: 3, answered: 2, presence: "unfocused" }, at(70));
    await recordHeartbeat(db, ali, assignmentId, { currentQuestion: 4, answered: 3, presence: "active" }, at(75));
    v = (await liveView(db, teacher, assignmentId, t0 + 76_000))!;
    row = v.students.find((s) => s.userId === ali)!;
    expect(row).toMatchObject({ status: "working", currentQuestion: 4, leftCount: 1, leftMs: 40_000, focusLossCount: 1, focusLossMs: 5_000 });
    expect(row.onQuestionMs).toBe(1_000);
    expect(v.students.find((s) => s.userId === bea)!.status).toBe("not_started");
    expect(v.events.map((e) => [e.kind, e.durationMs])).toEqual([
      ["focus_lost", 5_000],
      ["left", 40_000],
    ]);
  });

  it("grades a class reading once and shows the result to the teacher only", async () => {
    const answersNotGiven = { 1: "TRUE", 2: "TRUE", 3: "FALSE" }; // Q3 is NOT GIVEN in the seed passage
    const res = await submitAssignment(db, ali, assignmentId, { responses: answersNotGiven, confidence: {}, timeMs: {} });
    expect(res.items.find((i) => i.number === 3)?.correct).toBe(false);
    await expect(submitAssignment(db, ali, assignmentId, { responses: {}, confidence: {}, timeMs: {} })).rejects.toBeInstanceOf(ClassAccessError);
    await expect(submitAssignment(db, outsider, assignmentId, { responses: {}, confidence: {}, timeMs: {} })).rejects.toBeInstanceOf(ClassAccessError);
    expect(await recordHeartbeat(db, ali, assignmentId, { currentQuestion: 5, answered: 3, presence: "away" })).toBe(false);
    const [a] = await db.select({ mode: attempts.mode }).from(attempts).where(eq(attempts.id, res.attemptId));
    expect(a.mode).toBe("class");

    const v = (await liveView(db, teacher, assignmentId))!;
    expect(v.students.find((s) => s.userId === ali)).toMatchObject({ status: "submitted", score: res.score, maxScore: res.maxScore });

    const analytics = (await classAnalytics(db, teacher, classId))!;
    expect(analytics.students.map((s) => s.name)).toEqual(["Ali", "Bea"]);
    expect(analytics.students[0].mastery.true_false_not_given).toBeDefined();
    const q3 = analytics.assignments[0].questions.find((q) => q.number === 3)!;
    expect(q3).toMatchObject({ answered: 1, correct: 0, wrongBy: [ali], type: "true_false_not_given" });

    const report = (await studentReport(db, teacher, classId, ali))!;
    expect(report.mistakes.some((m) => m.number === 3 && m.response === "FALSE")).toBe(true);
    expect(report.classResults[0]).toMatchObject({ leftCount: 1, focusLossCount: 1, score: res.score });
    expect(await studentReport(db, other, classId, ali)).toBeNull();
    expect(await studentReport(db, teacher, classId, outsider)).toBeNull();
  });

  it("a reading closes by itself once its time and the grace period are over", async () => {
    const { id } = await startAssignment(db, teacher, { classId, slug: SLUG, minutes: 5 });
    const started = Date.now();
    await closeExpiredAssignments(db, started + 6 * 60_000); // inside the 2-minute grace
    expect((await listTeacherClasses(db, teacher)).find((c) => c.id === classId)?.openAssignmentId).toBe(id);
    await closeExpiredAssignments(db, started + 8 * 60_000);
    expect((await liveView(db, teacher, id))?.status).toBe("closed");
    expect(await pendingAssignments(db, bea)).toEqual([]);
    // Back to the original reading for the next test.
    ({ id: assignmentId } = await startAssignment(db, teacher, { classId, slug: SLUG, minutes: 20 }));
  });

  it("closing a reading stops new signals and late submissions", async () => {
    await expect(closeAssignment(db, other, assignmentId)).rejects.toBeInstanceOf(ClassAccessError);
    await closeAssignment(db, teacher, assignmentId);
    expect(await pendingAssignments(db, bea)).toEqual([]);
    expect(await recordHeartbeat(db, bea, assignmentId, { currentQuestion: 1, answered: 0, presence: "active" })).toBe(false);
  });

  it("ending early: the key stays locked while answers still count, and they stop counting after the grace period", async () => {
    const { id } = await startAssignment(db, teacher, { classId, slug: SLUG, minutes: 60 });
    await closeAssignment(db, teacher, id);
    const closed = Date.now();
    // Bea could still send her answers, so she must not get the key by submitting the passage as normal practice.
    expect(await passageLocked(db, bea, SLUG)).toBe(true);
    expect(await passageLocked(db, bea, SLUG, closed + 20 * 60_000)).toBe(false);
    // Long before the original 60 minutes are over, a late submission is refused.
    await db.update(classAssignments).set({ closedAt: new Date(closed - SUBMIT_GRACE_MS - 5000) }).where(eq(classAssignments.id, id));
    await expect(submitAssignment(db, bea, id, { responses: {}, confidence: {}, timeMs: {} })).rejects.toBeInstanceOf(ClassAccessError);
  });
});

describe("homework, weekly summary and anonymous statistics (features 31–33)", () => {
  const MIN = 60_000;
  let teacher: string;
  let other: string;
  let dan: string;
  let eda: string;
  let fay: string;
  let outsider: string;
  let classId: number;
  const none = { confidence: {}, timeMs: {} };

  beforeAll(async () => {
    teacher = await signUp("Teacher4", "teacher");
    other = await signUp("Teacher5", "teacher");
    dan = await signUp("Dan", "student");
    eda = await signUp("Eda", "student");
    fay = await signUp("Fay", "student");
    outsider = await signUp("Gus", "student");
    const c = await createClass(db, teacher, "Homework class");
    classId = c.id;
    for (const s of [dan, eda, fay]) await joinClass(db, s, c.code);
  });

  it("only the owner sets homework, with a usable due time", async () => {
    const now = Date.now();
    await expect(setHomework(db, other, { classId, slug: SLUG, minutes: 20, dueAt: now + 60 * MIN })).rejects.toBeInstanceOf(ClassAccessError);
    expect(await setHomework(db, teacher, { classId, slug: SLUG, minutes: 20, dueAt: now + 5 * MIN })).toMatchObject({ ok: false });
  });

  it("students start homework when they like; it stays open next to a live reading", async () => {
    const now = Date.now();
    const hw = await setHomework(db, teacher, { classId, slug: SLUG, minutes: 20, dueAt: now + 60 * MIN });
    if (!hw.ok) throw new Error(hw.error);
    const live = await startAssignment(db, teacher, { classId, slug: SLUG, minutes: 20 });
    // Live first, then homework; starting a live reading does not close homework.
    expect((await pendingAssignments(db, dan)).map((a) => [a.id, a.kind])).toEqual([
      [live.id, "live"],
      [hw.id, "homework"],
    ]);
    expect((await listTeacherClasses(db, teacher)).find((c) => c.id === classId)?.openAssignmentId).toBe(live.id);
    await closeAssignment(db, teacher, live.id);

    expect(await getStudentAssignment(db, outsider, hw.id)).toBeNull();
    await expect(startHomework(db, outsider, hw.id)).rejects.toBeInstanceOf(ClassAccessError);
    // No signals before Start: the timer has not begun.
    expect(await recordHeartbeat(db, dan, hw.id, { currentQuestion: 1, answered: 0, presence: "active" })).toBe(false);

    const started = await startHomework(db, dan, hw.id);
    expect(started.myStartedAt).not.toBeNull();
    expect(started.deadline).toBe(started.myStartedAt! + 20 * MIN);
    // Pressing Start again keeps the first start.
    expect((await startHomework(db, dan, hw.id)).myStartedAt).toBe(started.myStartedAt);
    expect(await recordHeartbeat(db, dan, hw.id, { currentQuestion: 2, answered: 1, presence: "away" })).toBe(true);
    await startHomework(db, eda, hw.id);

    await submitAssignment(db, dan, hw.id, { responses: { 1: "TRUE", 2: "TRUE", 3: "NOT GIVEN" }, ...none });
    await submitAssignment(db, eda, hw.id, { responses: { 1: "FALSE" }, ...none });
    await expect(submitAssignment(db, fay, hw.id, { responses: {}, ...none })).rejects.toBeInstanceOf(ClassAccessError); // never started

    // Two submissions: the class average stays hidden.
    const mine = (await studentClassResults(db, dan)).find((r) => r.assignmentId === hw.id)!;
    expect(mine).toMatchObject({ kind: "homework", state: "submitted", classAvgPct: null, submittedCount: 2 });
    expect(mine.myPct).not.toBeNull();
    expect(Object.keys(mine)).not.toContain("names");

    // The teacher ends it early: Fay, who never started, missed it; the teacher sees who.
    await expect(closeAssignment(db, other, hw.id)).rejects.toBeInstanceOf(ClassAccessError);
    await closeAssignment(db, teacher, hw.id);
    const a = (await classAnalytics(db, teacher, classId))!.assignments.find((x) => x.id === hw.id)!;
    expect(a).toMatchObject({ kind: "homework", status: "closed", submitted: 2 });
    expect(a.notSubmitted).toEqual([{ userId: fay, name: "Fay", state: "missed" }]);
    const v = (await liveView(db, teacher, hw.id))!;
    expect(v.kind).toBe("homework");
    expect(v.students.find((s) => s.userId === fay)!.homework).toBe("missed");
    expect(v.students.find((s) => s.userId === dan)!).toMatchObject({ homework: "submitted", leftCount: 1 });
    expect(await pendingAssignments(db, fay)).toEqual([]);
    await expect(startHomework(db, fay, hw.id)).rejects.toBeInstanceOf(ClassAccessError);
  });

  it("a student's time never runs past the due time", async () => {
    const now = Date.now();
    const hw = await setHomework(db, teacher, { classId, slug: SLUG, minutes: 30, dueAt: now + 15 * MIN });
    if (!hw.ok) throw new Error(hw.error);
    const a = await startHomework(db, fay, hw.id, new Date(now + 10 * MIN));
    expect(a.deadline).toBe(Math.floor((now + 15 * MIN) / 1000) * 1000); // stored to the second
  });

  it("shows the class average once 3 students submitted, never who scored what", async () => {
    const hw = await setHomework(db, teacher, { classId, slug: SLUG, minutes: 20, dueAt: Date.now() + 60 * MIN });
    if (!hw.ok) throw new Error(hw.error);
    for (const s of [dan, eda, fay]) {
      await startHomework(db, s, hw.id);
      await submitAssignment(db, s, hw.id, { responses: { 1: "TRUE" }, ...none });
    }
    const r = (await studentClassResults(db, eda)).find((x) => x.assignmentId === hw.id)!;
    expect(r.submittedCount).toBe(3);
    expect(r.classAvgPct).not.toBeNull();
    expect(JSON.stringify(r)).not.toMatch(/Dan|Fay/);
    expect(await studentClassResults(db, outsider)).toEqual([]);
  });

  it("sums up the week for the teacher and flags who needs attention", async () => {
    expect(await weeklySummary(db, other, classId)).toBeNull();
    const w = (await weeklySummary(db, teacher, classId))!;
    expect(w.rows.map((r) => r.name)).toEqual(["Dan", "Eda", "Fay"]);
    const dan_ = w.rows.find((r) => r.name === "Dan")!;
    expect(dan_.answers).toBeGreaterThan(0);
    expect(dan_.activeDays).toBe(1);
    expect(dan_.homeworkDone).toBe(2);
    const fay_ = w.rows.find((r) => r.name === "Fay")!;
    expect(fay_.homeworkMissed).toBe(1);
    expect(fay_.flags).toContain("missed_homework");
    expect(w.totals.homeworkSet).toBe(3);
  });

  it("homework closes by itself after its due time and the grace period", async () => {
    const now = Date.now();
    const hw = await setHomework(db, teacher, { classId, slug: SLUG, minutes: 20, dueAt: now + 30 * MIN });
    if (!hw.ok) throw new Error(hw.error);
    await closeExpiredAssignments(db, now + 31 * MIN); // inside the grace period
    expect((await liveView(db, teacher, hw.id, now + 31 * MIN))?.status).toBe("open");
    await closeExpiredAssignments(db, now + 33 * MIN);
    expect((await liveView(db, teacher, hw.id, now + 33 * MIN))?.status).toBe("closed");
  });
});

describe("teacher passage browser (feature 34)", () => {
  it("hides the answer key from other teachers while a class is doing the passage", async () => {
    const owner = await signUp("Kim", "teacher");
    const stranger = await signUp("Lee", "teacher");
    const [{ id: passageId }] = await db.select({ id: passages.id }).from(passages).where(eq(passages.slug, SLUG));
    const cls = await createClass(db, owner, "Key lock");
    const now = Date.now();
    // Close anything earlier tests left open on this passage.
    await closeExpiredAssignments(db, now + 90 * 24 * 60 * 60_000);
    expect(await answerKeyLocked(db, stranger, passageId, now)).toBe(false);

    const hw = await setHomework(db, owner, { classId: cls.id, slug: SLUG, minutes: 20, dueAt: now + 60 * 60_000 });
    if (!hw.ok) throw new Error(hw.error);
    expect(await answerKeyLocked(db, stranger, passageId, now)).toBe(true);
    // The class's own teacher still sees it.
    expect(await answerKeyLocked(db, owner, passageId, now)).toBe(false);
    // After the due time and grace period the key is visible again.
    expect(await answerKeyLocked(db, stranger, passageId, now + 63 * 60_000)).toBe(false);

    const live = await startAssignment(db, owner, { classId: cls.id, slug: SLUG, minutes: 20 });
    expect(await answerKeyLocked(db, stranger, passageId)).toBe(true);
    await closeAssignment(db, owner, live.id);
    expect(await answerKeyLocked(db, stranger, passageId)).toBe(false);
  });
});
