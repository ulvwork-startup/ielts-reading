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
  classAnalytics,
  closeExpiredAssignments,
  listTeacherClasses,
  ClassAccessError,
  closeAssignment,
  createClass,
  getStudentAssignment,
  joinClass,
  liveView,
  pendingAssignments,
  recordHeartbeat,
  startAssignment,
  studentReport,
  submitAssignment,
} from "./classes";
import { createDb, type Db } from "./client";
import { runMigrations } from "./migrate";
import { recordAttempt } from "./practice";
import { attempts, users } from "./schema";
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
});
