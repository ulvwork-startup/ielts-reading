import { and, asc, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import {
  anonymousAverage,
  applyPresence,
  dueAtProblem,
  homeworkDeadline,
  homeworkState,
  liveStatus,
  makeClassCode,
  normalizeClassCode,
  presenceTotals,
  questionStats,
  weakestGroups,
  weakestTypeOfWeek,
  weeklyRows,
  WEEK_MS,
  type HomeworkState,
  type LiveStatus,
  type Presence,
  type QuestionStat,
  type WeekRow,
} from "../lib/classroom/classroom";
import type { QuestionType } from "../lib/content/schema";
import { buildSkillMap, type SkillMap } from "../lib/progress/levels";
import type { Db } from "./client";
import { getReadablePassage } from "./uploads";
import { listMistakes, recordAttempt, type AttemptResult, type MistakeEntry, type Submission } from "./practice";
import {
  answers,
  assignmentEvents,
  assignmentProgress,
  attempts,
  classAssignments,
  classes,
  classMembers,
  passages,
  questionGroups,
  questions,
  skillScores,
  users,
} from "./schema";

/**
 * Classroom mode (features 26–29, 31–33). Every exported function takes the acting user's id and checks
 * what that user may see: a teacher only their own classes, a student only classes they joined.
 * Nothing here trusts an id from the browser without that check.
 */

export class ClassAccessError extends Error {}

async function roleOf(db: Db, userId: string) {
  const [u] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  return u?.role ?? null;
}

async function requireTeacher(db: Db, userId: string) {
  if ((await roleOf(db, userId)) !== "teacher") throw new ClassAccessError("Teachers only");
}

/** The class if this teacher owns it, else null. */
async function ownedClass(db: Db, teacherId: string, classId: number) {
  const [c] = await db
    .select()
    .from(classes)
    .where(and(eq(classes.id, classId), eq(classes.teacherId, teacherId)));
  return c ?? null;
}

async function isMember(db: Db, userId: string, classId: number) {
  const [m] = await db
    .select({ userId: classMembers.userId })
    .from(classMembers)
    .where(and(eq(classMembers.classId, classId), eq(classMembers.userId, userId)));
  return Boolean(m);
}

// ---------- Classes and joining (feature 26) ----------

export type ClassSummary = {
  id: number;
  name: string;
  code: string;
  students: number;
  /** The live reading running now, if any. */
  openAssignmentId: number | null;
  /** Open homework (feature 31) and the nearest due time among them. */
  openHomework: number;
  nextDueAt: number | null;
};

export async function createClass(db: Db, teacherId: string, name: string): Promise<ClassSummary> {
  await requireTeacher(db, teacherId);
  const clean = name.trim().slice(0, 80);
  if (!clean) throw new ClassAccessError("Give the class a name");
  for (let i = 0; i < 10; i++) {
    const code = makeClassCode();
    const [row] = await db.insert(classes).values({ teacherId, name: clean, code }).onConflictDoNothing().returning();
    if (row) return { id: row.id, name: row.name, code: row.code, students: 0, openAssignmentId: null, openHomework: 0, nextDueAt: null };
  }
  throw new Error("Could not create a unique class code");
}

export async function listTeacherClasses(db: Db, teacherId: string): Promise<ClassSummary[]> {
  await closeExpiredAssignments(db);
  const rows = await db.select().from(classes).where(eq(classes.teacherId, teacherId)).orderBy(asc(classes.createdAt));
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const members = await db.select({ classId: classMembers.classId }).from(classMembers).where(inArray(classMembers.classId, ids));
  const open = await db
    .select({ id: classAssignments.id, classId: classAssignments.classId, kind: classAssignments.kind, dueAt: classAssignments.dueAt })
    .from(classAssignments)
    .where(and(inArray(classAssignments.classId, ids), eq(classAssignments.status, "open")));
  return rows.map((r) => {
    const hw = open.filter((o) => o.classId === r.id && o.kind === "homework");
    return {
      id: r.id,
      name: r.name,
      code: r.code,
      students: members.filter((m) => m.classId === r.id).length,
      openAssignmentId: open.find((o) => o.classId === r.id && o.kind === "live")?.id ?? null,
      openHomework: hw.length,
      nextDueAt: hw.length ? Math.min(...hw.map((h) => h.dueAt!.getTime())) : null,
    };
  });
}

export type JoinResult = { ok: true; classId: number; name: string } | { ok: false; error: string };

export async function joinClass(db: Db, userId: string, rawCode: string): Promise<JoinResult> {
  if ((await roleOf(db, userId)) !== "student") return { ok: false, error: "Only student accounts can join a class." };
  const code = normalizeClassCode(rawCode);
  if (!code) return { ok: false, error: "A class code has 6 letters and numbers." };
  const [c] = await db.select().from(classes).where(eq(classes.code, code));
  if (!c) return { ok: false, error: "No class has this code. Check it with your teacher." };
  await db.insert(classMembers).values({ classId: c.id, userId }).onConflictDoNothing();
  return { ok: true, classId: c.id, name: c.name };
}

export type StudentClass = { id: number; name: string; teacher: string };

export async function listStudentClasses(db: Db, userId: string): Promise<StudentClass[]> {
  return db
    .select({ id: classes.id, name: classes.name, teacher: users.displayName })
    .from(classMembers)
    .innerJoin(classes, eq(classMembers.classId, classes.id))
    .innerJoin(users, eq(classes.teacherId, users.id))
    .where(eq(classMembers.userId, userId))
    .orderBy(asc(classes.name));
}

// ---------- Assignments (feature 26) ----------

export const DEFAULT_ASSIGNMENT_MINUTES = 20;
/** Answers still count this long after the deadline (auto-submit at 00:00, a slow connection). */
export const SUBMIT_GRACE_MS = 2 * 60_000;

const deadlineSec = sql`${classAssignments.startedAt} + ${classAssignments.timeLimitMs} / 1000`;

/**
 * Closes readings whose time (plus the grace period) is over. Runs lazily whenever classes or readings
 * are read, so a reading never stays "running" after its time just because nobody pressed End.
 */
export async function closeExpiredAssignments(db: Db, now = Date.now()): Promise<void> {
  const cutoff = Math.floor((now - SUBMIT_GRACE_MS) / 1000);
  await db
    .update(classAssignments)
    .set({ status: "closed", closedAt: sql`${deadlineSec}` })
    .where(and(eq(classAssignments.status, "open"), eq(classAssignments.kind, "live"), sql`${deadlineSec} < ${cutoff}`));
  // Homework closes at its due time (a student who started just before it still has the grace period).
  await db
    .update(classAssignments)
    .set({ status: "closed", closedAt: sql`${classAssignments.dueAt}` })
    .where(and(eq(classAssignments.status, "open"), eq(classAssignments.kind, "homework"), sql`${classAssignments.dueAt} < ${cutoff}`));
}

/**
 * Teacher passage browser (feature 34): is this passage open right now as a class reading or homework in a class
 * another teacher owns? Anyone can open a teacher account, so while it is, the answer key stays hidden from every
 * other teacher (a student with a second, teacher account must not read the key of their own class reading).
 */
export async function answerKeyLocked(db: Db, teacherId: string, passageId: number, now = Date.now()): Promise<boolean> {
  await closeExpiredAssignments(db, now);
  const [row] = await db
    .select({ id: classAssignments.id })
    .from(classAssignments)
    .innerJoin(classes, eq(classes.id, classAssignments.classId))
    .where(and(eq(classAssignments.passageId, passageId), eq(classAssignments.status, "open"), sql`${classes.teacherId} <> ${teacherId}`))
    .limit(1);
  return Boolean(row);
}

export async function startAssignment(
  db: Db,
  teacherId: string,
  input: { classId: number; slug: string; minutes: number },
): Promise<{ id: number }> {
  await requireTeacher(db, teacherId);
  const c = await ownedClass(db, teacherId, input.classId);
  if (!c) throw new ClassAccessError("Class not found");
  // Bank passages, or the teacher's own uploaded passage (feature 30), through the single access rule.
  const passage = await getReadablePassage(db, input.slug, teacherId);
  if (!passage) throw new ClassAccessError("Passage not found");
  const minutes = Math.min(90, Math.max(5, Math.round(input.minutes)));
  const now = new Date();
  return db.transaction(async (tx) => {
    // One live reading at a time per class: starting a new one closes the previous one (homework stays open).
    await tx
      .update(classAssignments)
      .set({ status: "closed", closedAt: now })
      .where(and(eq(classAssignments.classId, c.id), eq(classAssignments.status, "open"), eq(classAssignments.kind, "live")));
    const [row] = await tx
      .insert(classAssignments)
      .values({ classId: c.id, passageId: passage.id, timeLimitMs: minutes * 60_000, startedAt: now })
      .returning({ id: classAssignments.id });
    return row;
  });
}

/**
 * Homework (feature 31): a reading due at `dueAt`. Students start it when they like; several can be open at once.
 * Returns an error message for a due time that can't be used.
 */
export async function setHomework(
  db: Db,
  teacherId: string,
  input: { classId: number; slug: string; minutes: number; dueAt: number },
  now = Date.now(),
): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  await requireTeacher(db, teacherId);
  const c = await ownedClass(db, teacherId, input.classId);
  if (!c) throw new ClassAccessError("Class not found");
  const passage = await getReadablePassage(db, input.slug, teacherId);
  if (!passage) throw new ClassAccessError("Passage not found");
  const problem = dueAtProblem(input.dueAt, now);
  if (problem) return { ok: false, error: problem };
  const minutes = Math.min(90, Math.max(5, Math.round(input.minutes)));
  const [row] = await db
    .insert(classAssignments)
    .values({
      classId: c.id,
      passageId: passage.id,
      timeLimitMs: minutes * 60_000,
      kind: "homework",
      dueAt: new Date(input.dueAt),
      startedAt: new Date(now),
    })
    .returning({ id: classAssignments.id });
  return { ok: true, id: row.id };
}

async function ownedAssignment(db: Db, teacherId: string, assignmentId: number) {
  const [row] = await db
    .select({ a: classAssignments, c: classes })
    .from(classAssignments)
    .innerJoin(classes, eq(classAssignments.classId, classes.id))
    .where(and(eq(classAssignments.id, assignmentId), eq(classes.teacherId, teacherId)));
  return row ?? null;
}

export async function closeAssignment(db: Db, teacherId: string, assignmentId: number): Promise<void> {
  const row = await ownedAssignment(db, teacherId, assignmentId);
  if (!row) throw new ClassAccessError("Assignment not found");
  await db
    .update(classAssignments)
    .set({ status: "closed", closedAt: new Date() })
    .where(and(eq(classAssignments.id, assignmentId), eq(classAssignments.status, "open")));
}

export type StudentAssignment = {
  id: number;
  className: string;
  slug: string;
  title: string;
  kind: "live" | "homework";
  /** Live: when the teacher started it. Homework: when it was set. */
  startedAt: number;
  timeLimitMs: number;
  /** Homework only. */
  dueAt: number | null;
  /** Homework: when this student pressed Start (their timer), null before. */
  myStartedAt: number | null;
  /** When this student's time ends: live = teacher's start + limit, or when the teacher ended it; homework = their start + limit, capped at the due time (null before they start). */
  deadline: number | null;
  status: "open" | "closed";
  submitted: boolean;
};

/**
 * The homework rule for one assignment: the due time, or the moment the teacher ended it if that was earlier
 * (after ending, nobody new can start; a student already working keeps the grace period).
 */
function hwRule(a: { timeLimitMs: number; dueAt: Date | null; closedAt: Date | null }) {
  const due = a.dueAt!.getTime();
  return { timeLimitMs: a.timeLimitMs, dueAt: a.closedAt ? Math.min(due, a.closedAt.getTime()) : due };
}

function toStudentAssignment(
  a: typeof classAssignments.$inferSelect,
  extra: { className: string; slug: string; title: string; myStartedAt: Date | null; submittedAt: Date | null },
): StudentAssignment {
  const myStartedAt = extra.myStartedAt?.getTime() ?? null;
  const dueAt = a.dueAt?.getTime() ?? null;
  const deadline =
    a.kind === "live"
      ? Math.min(a.startedAt.getTime() + a.timeLimitMs, a.closedAt?.getTime() ?? Infinity)
      : myStartedAt !== null && dueAt !== null
        ? homeworkDeadline(myStartedAt, a.timeLimitMs, hwRule(a).dueAt)
        : null;
  return {
    id: a.id,
    className: extra.className,
    slug: extra.slug,
    title: extra.title,
    kind: a.kind,
    startedAt: a.startedAt.getTime(),
    timeLimitMs: a.timeLimitMs,
    dueAt,
    myStartedAt,
    deadline,
    status: a.status,
    submitted: Boolean(extra.submittedAt),
  };
}

/**
 * Open readings and homework in the student's classes that they haven't submitted and can still do
 * (homework not started before its due time drops out). Live readings first, then homework by due time.
 */
export async function pendingAssignments(db: Db, userId: string, now = Date.now()): Promise<StudentAssignment[]> {
  await closeExpiredAssignments(db, now);
  const rows = await db
    .select({
      a: classAssignments,
      className: classes.name,
      slug: passages.slug,
      title: passages.title,
      myStartedAt: assignmentProgress.startedAt,
      submittedAt: assignmentProgress.submittedAt,
    })
    .from(classMembers)
    .innerJoin(classes, eq(classMembers.classId, classes.id))
    .innerJoin(classAssignments, and(eq(classAssignments.classId, classes.id), eq(classAssignments.status, "open")))
    .innerJoin(passages, eq(classAssignments.passageId, passages.id))
    .leftJoin(
      assignmentProgress,
      and(eq(assignmentProgress.assignmentId, classAssignments.id), eq(assignmentProgress.userId, userId)),
    )
    .where(eq(classMembers.userId, userId))
    .orderBy(desc(classAssignments.startedAt));
  return rows
    .map((r) => toStudentAssignment(r.a, r))
    .filter((a) => !a.submitted)
    .filter((a) => a.kind === "live" || homeworkState({ startedAt: a.myStartedAt, submittedAt: null }, { timeLimitMs: a.timeLimitMs, dueAt: a.dueAt! }, now, SUBMIT_GRACE_MS) !== "missed")
    .sort((x, y) => (x.kind === y.kind ? (x.kind === "homework" ? x.dueAt! - y.dueAt! : 0) : x.kind === "live" ? -1 : 1));
}

/** One assignment as the student sees it; null unless they are in the class. */
export async function getStudentAssignment(db: Db, userId: string, assignmentId: number): Promise<StudentAssignment | null> {
  await closeExpiredAssignments(db);
  const [row] = await db
    .select({ a: classAssignments, className: classes.name, slug: passages.slug, title: passages.title })
    .from(classAssignments)
    .innerJoin(classes, eq(classAssignments.classId, classes.id))
    .innerJoin(passages, eq(classAssignments.passageId, passages.id))
    .where(eq(classAssignments.id, assignmentId));
  if (!row || !(await isMember(db, userId, row.a.classId))) return null;
  const [p] = await db
    .select({ startedAt: assignmentProgress.startedAt, submittedAt: assignmentProgress.submittedAt })
    .from(assignmentProgress)
    .where(and(eq(assignmentProgress.assignmentId, assignmentId), eq(assignmentProgress.userId, userId)));
  return toStudentAssignment(row.a, { ...row, myStartedAt: p?.startedAt ?? null, submittedAt: p?.submittedAt ?? null });
}

/**
 * The student presses Start on a homework: their timer begins now (once; pressing again keeps the first start).
 * Refused after the due time or once the homework is closed.
 */
export async function startHomework(db: Db, userId: string, assignmentId: number, now = new Date()): Promise<StudentAssignment> {
  const a = await getStudentAssignment(db, userId, assignmentId);
  if (!a || a.kind !== "homework") throw new ClassAccessError("Homework not found");
  if (a.submitted) throw new ClassAccessError("Already submitted");
  if (a.myStartedAt !== null) return a;
  if (a.status !== "open" || now.getTime() >= a.dueAt!) throw new ClassAccessError("This homework is closed");
  await db
    .insert(assignmentProgress)
    .values({ assignmentId, userId, startedAt: now, lastSeenAt: now, presenceSince: now })
    .onConflictDoNothing();
  return (await getStudentAssignment(db, userId, assignmentId))!;
}

/** Whether answers for this assignment are still accepted from this student (their deadline plus the grace period). */
function canStillSubmit(a: StudentAssignment, now: number): boolean {
  // The deadline is already capped at the moment the teacher ended it, so ending it leaves only the grace period.
  return a.deadline !== null && now <= a.deadline + SUBMIT_GRACE_MS;
}

/**
 * Whether this passage's answers must stay hidden from the student: they have it as an unsubmitted class reading or
 * homework that is open, or that ended moments ago and still accepts their answers (otherwise they could read the
 * key in another tab and then submit). The tutor and normal grading check this.
 */
export async function passageLocked(db: Db, userId: string, slug: string, now = Date.now()): Promise<boolean> {
  if ((await pendingAssignments(db, userId, now)).some((a) => a.slug === slug)) return true;
  const ended = await db
    .select({
      a: classAssignments,
      className: classes.name,
      slug: passages.slug,
      title: passages.title,
      myStartedAt: assignmentProgress.startedAt,
      submittedAt: assignmentProgress.submittedAt,
    })
    .from(classMembers)
    .innerJoin(classes, eq(classMembers.classId, classes.id))
    .innerJoin(classAssignments, and(eq(classAssignments.classId, classes.id), eq(classAssignments.status, "closed")))
    .innerJoin(passages, and(eq(classAssignments.passageId, passages.id), eq(passages.slug, slug)))
    .leftJoin(assignmentProgress, and(eq(assignmentProgress.assignmentId, classAssignments.id), eq(assignmentProgress.userId, userId)))
    .where(eq(classMembers.userId, userId));
  return ended.map((r) => toStudentAssignment(r.a, r)).some((a) => !a.submitted && canStillSubmit(a, now));
}

// ---------- Live signals from the student (features 28, 29) ----------

export type Heartbeat = { currentQuestion: number | null; answered: number; presence: Presence };

/**
 * Records where the student is and whether the reading is on screen. Ignored after submitting
 * or once the assignment is closed. Returns false when the signal was not accepted.
 */
export async function recordHeartbeat(db: Db, userId: string, assignmentId: number, hb: Heartbeat, now = new Date()): Promise<boolean> {
  const a = await getStudentAssignment(db, userId, assignmentId);
  if (!a || a.status !== "open" || a.submitted) return false;
  // Homework: only after Start (the reading page needs it) and while the student's own time runs.
  if (a.kind === "homework" && !canStillSubmit(a, now.getTime())) return false;
  const t = now.getTime();

  const [cur] = await db
    .select()
    .from(assignmentProgress)
    .where(and(eq(assignmentProgress.assignmentId, assignmentId), eq(assignmentProgress.userId, userId)));

  const counters = cur
    ? {
        presence: cur.presence,
        presenceSince: cur.presenceSince?.getTime() ?? null,
        leftCount: cur.leftCount,
        leftMs: cur.leftMs,
        focusLossCount: cur.focusLossCount,
        focusLossMs: cur.focusLossMs,
      }
    : { presence: "active" as const, presenceSince: t, leftCount: 0, leftMs: 0, focusLossCount: 0, focusLossMs: 0 };
  const change = applyPresence(counters, hb.presence, t);
  const question = hb.currentQuestion ?? cur?.currentQuestion ?? null;
  const questionSince =
    cur && cur.currentQuestion === question && cur.questionSince ? cur.questionSince : question === null ? null : now;

  const values = {
    currentQuestion: question,
    answered: Math.max(0, Math.min(200, Math.round(hb.answered))),
    questionSince,
    presence: change.next.presence,
    presenceSince: change.next.presenceSince === null ? null : new Date(change.next.presenceSince),
    leftCount: change.next.leftCount,
    leftMs: change.next.leftMs,
    focusLossCount: change.next.focusLossCount,
    focusLossMs: change.next.focusLossMs,
    lastSeenAt: now,
  };

  await db.transaction(async (tx) => {
    if (cur) {
      await tx
        .update(assignmentProgress)
        .set(values)
        .where(and(eq(assignmentProgress.assignmentId, assignmentId), eq(assignmentProgress.userId, userId)));
    } else {
      await tx.insert(assignmentProgress).values({ assignmentId, userId, startedAt: now, ...values });
    }
    if (change.closed) {
      const [open] = await tx
        .select({ id: assignmentEvents.id })
        .from(assignmentEvents)
        .where(
          and(
            eq(assignmentEvents.assignmentId, assignmentId),
            eq(assignmentEvents.userId, userId),
            eq(assignmentEvents.kind, change.closed.kind),
            isNull(assignmentEvents.durationMs),
          ),
        )
        .orderBy(desc(assignmentEvents.id))
        .limit(1);
      if (open) await tx.update(assignmentEvents).set({ durationMs: change.closed.durationMs }).where(eq(assignmentEvents.id, open.id));
    }
    if (change.opened)
      await tx.insert(assignmentEvents).values({ assignmentId, userId, kind: change.opened, question, startedAt: now });
  });
  return true;
}

/** Grades the student's answers (mode "class"); allowed once, while the assignment is open or just after time ran out. */
export async function submitAssignment(
  db: Db,
  userId: string,
  assignmentId: number,
  sub: Omit<Submission, "slug" | "startedAt">,
): Promise<AttemptResult> {
  const a = await getStudentAssignment(db, userId, assignmentId);
  if (!a) throw new ClassAccessError("Assignment not found");
  if (a.submitted) throw new ClassAccessError("Already submitted");
  if (!canStillSubmit(a, Date.now())) throw new ClassAccessError(a.kind === "homework" ? "Time for this homework is over" : "This reading is closed");

  const [p] = await db
    .select()
    .from(assignmentProgress)
    .where(and(eq(assignmentProgress.assignmentId, assignmentId), eq(assignmentProgress.userId, userId)));
  const startedAt = p?.startedAt.getTime() ?? a.startedAt;
  const result = await recordAttempt(db, userId, { ...sub, slug: a.slug, startedAt }, { mode: "class" });

  const now = new Date();
  const final = p
    ? applyPresence(
        {
          presence: p.presence,
          presenceSince: p.presenceSince?.getTime() ?? null,
          leftCount: p.leftCount,
          leftMs: p.leftMs,
          focusLossCount: p.focusLossCount,
          focusLossMs: p.focusLossMs,
        },
        "active",
        now.getTime(),
      ).next
    : null;
  const done = {
    submittedAt: now,
    attemptId: result.attemptId,
    score: result.score,
    maxScore: result.maxScore,
    presence: "active" as const,
    lastSeenAt: now,
    answered: Object.keys(sub.responses).length,
  };
  if (p)
    await db
      .update(assignmentProgress)
      .set({ ...done, leftMs: final!.leftMs, focusLossMs: final!.focusLossMs })
      .where(and(eq(assignmentProgress.assignmentId, assignmentId), eq(assignmentProgress.userId, userId)));
  else await db.insert(assignmentProgress).values({ assignmentId, userId, startedAt: new Date(startedAt), ...done });
  return result;
}

// ---------- Teacher views (features 27, 28, 29) ----------

export type LiveStudent = {
  userId: string;
  name: string;
  status: LiveStatus;
  /** Homework only: to do / in progress / submitted / missed. */
  homework: HomeworkState | null;
  currentQuestion: number | null;
  onQuestionMs: number | null;
  answered: number;
  leftCount: number;
  leftMs: number;
  focusLossCount: number;
  focusLossMs: number;
  score: number | null;
  maxScore: number | null;
};

export type LiveView = {
  assignmentId: number;
  classId: number;
  className: string;
  code: string;
  title: string;
  slug: string;
  /** Null for an uploaded passage (band unknown). */
  band: number | null;
  status: "open" | "closed";
  kind: "live" | "homework";
  /** Homework only. */
  dueAt: number | null;
  startedAt: number;
  timeLimitMs: number;
  totalQuestions: number;
  students: LiveStudent[];
  events: { userId: string; kind: "left" | "focus_lost"; question: number | null; at: number; durationMs: number | null }[];
  now: number;
};

/** What the teacher sees while the reading runs (polled every few seconds). Null unless the teacher owns the class. */
export async function liveView(db: Db, teacherId: string, assignmentId: number, now = Date.now()): Promise<LiveView | null> {
  await closeExpiredAssignments(db, Math.max(now, Date.now()));
  const row = await ownedAssignment(db, teacherId, assignmentId);
  if (!row) return null;
  const { a, c } = row;
  const [passage] = await db
    .select({ slug: passages.slug, title: passages.title, band: passages.difficulty })
    .from(passages)
    .where(eq(passages.id, a.passageId));
  const qs = await db
    .select({ id: questions.id })
    .from(questions)
    .innerJoin(
      questionGroups,
      eq(questions.groupId, questionGroups.id),
    )
    .where(eq(questionGroups.passageId, a.passageId));

  const roster = await db
    .select({ userId: users.id, name: users.displayName })
    .from(classMembers)
    .innerJoin(users, eq(classMembers.userId, users.id))
    .where(eq(classMembers.classId, c.id))
    .orderBy(asc(users.displayName));
  const progress = await db.select().from(assignmentProgress).where(eq(assignmentProgress.assignmentId, assignmentId));
  const byUser = new Map(progress.map((p) => [p.userId, p]));
  const events = await db
    .select()
    .from(assignmentEvents)
    .where(eq(assignmentEvents.assignmentId, assignmentId))
    .orderBy(desc(assignmentEvents.startedAt))
    .limit(50);

  return {
    assignmentId: a.id,
    classId: c.id,
    className: c.name,
    code: c.code,
    title: passage.title,
    slug: passage.slug,
    band: passage.band,
    status: a.status,
    kind: a.kind,
    dueAt: a.dueAt?.getTime() ?? null,
    startedAt: a.startedAt.getTime(),
    timeLimitMs: a.timeLimitMs,
    totalQuestions: qs.length,
    now,
    students: roster.map(({ userId, name }) => {
      const p = byUser.get(userId);
      const counters = p
        ? presenceTotals(
            {
              presence: p.presence,
              presenceSince: p.presenceSince?.getTime() ?? null,
              leftCount: p.leftCount,
              leftMs: p.leftMs,
              focusLossCount: p.focusLossCount,
              focusLossMs: p.focusLossMs,
            },
            p.submittedAt ? p.submittedAt.getTime() : now,
          )
        : { leftCount: 0, leftMs: 0, focusLossCount: 0, focusLossMs: 0 };
      const status = liveStatus(
        p ? { presence: p.presence, lastSeenAt: p.lastSeenAt.getTime(), submittedAt: p.submittedAt?.getTime() ?? null } : null,
        now,
      );
      return {
        userId,
        name,
        status,
        homework:
          a.kind === "homework" && a.dueAt
            ? homeworkState(
                { startedAt: p?.startedAt.getTime() ?? null, submittedAt: p?.submittedAt?.getTime() ?? null },
                hwRule(a),
                now,
                SUBMIT_GRACE_MS,
              )
            : null,
        currentQuestion: p?.submittedAt ? null : (p?.currentQuestion ?? null),
        onQuestionMs: p?.questionSince && !p.submittedAt ? Math.max(0, now - p.questionSince.getTime()) : null,
        answered: p?.answered ?? 0,
        ...counters,
        score: p?.score ?? null,
        maxScore: p?.maxScore ?? null,
      };
    }),
    events: events.map((e) => ({
      userId: e.userId,
      kind: e.kind,
      question: e.question,
      at: e.startedAt.getTime(),
      durationMs: e.durationMs, // null = still going on
    })),
  };
}

export type ClassAnalytics = {
  id: number;
  name: string;
  code: string;
  students: {
    userId: string;
    name: string;
    level: number | null;
    mastery: Partial<Record<QuestionType, number>>;
    answers: number;
  }[];
  groups: { type: string; userIds: string[] }[];
  assignments: {
    id: number;
    title: string;
    slug: string;
    kind: "live" | "homework";
    dueAt: number | null;
    status: "open" | "closed";
    startedAt: number;
    submitted: number;
    /** Homework: class members who have not submitted, with where they are (to do, in progress, missed). */
    notSubmitted: { userId: string; name: string; state: HomeworkState }[];
    averagePct: number | null;
    questions: (QuestionStat & { type: QuestionType })[];
  }[];
};

/** Class overview for the teacher: mastery per student and type, weakest-type groups, per-question results. */
export async function classAnalytics(db: Db, teacherId: string, classId: number, now = Date.now()): Promise<ClassAnalytics | null> {
  await closeExpiredAssignments(db, now);
  const c = await ownedClass(db, teacherId, classId);
  if (!c) return null;
  const roster = await db
    .select({ userId: users.id, name: users.displayName, level: users.level })
    .from(classMembers)
    .innerJoin(users, eq(classMembers.userId, users.id))
    .where(eq(classMembers.classId, classId))
    .orderBy(asc(users.displayName));
  const ids = roster.map((r) => r.userId);
  const scores = ids.length ? await db.select().from(skillScores).where(inArray(skillScores.userId, ids)) : [];

  const students = roster.map((r) => {
    const own = scores.filter((s) => s.userId === r.userId && !s.skill.startsWith("skill:"));
    return {
      userId: r.userId,
      name: r.name,
      level: r.level,
      mastery: Object.fromEntries(own.map((s) => [s.skill, s.mastery])) as Partial<Record<QuestionType, number>>,
      answers: own.reduce((n, s) => n + s.attemptsCount, 0),
    };
  });
  const groups = weakestGroups(
    students.map((s) => ({ userId: s.userId, mastery: new Map(Object.entries(s.mastery) as [string, number][]) })),
  );

  const assignmentRows = await db
    .select({ a: classAssignments, title: passages.title, slug: passages.slug })
    .from(classAssignments)
    .innerJoin(passages, eq(classAssignments.passageId, passages.id))
    .where(eq(classAssignments.classId, classId))
    .orderBy(desc(classAssignments.startedAt))
    .limit(20);

  const assignments = [];
  for (const r of assignmentRows) {
    const prog = await db.select().from(assignmentProgress).where(eq(assignmentProgress.assignmentId, r.a.id));
    const done = prog.filter((p) => p.submittedAt && p.attemptId !== null && ids.includes(p.userId));
    const attemptIds = done.map((p) => p.attemptId!);
    const rows = attemptIds.length
      ? await db
          .select({ userId: attempts.userId, number: questions.number, correct: answers.isCorrect, type: questionGroups.type })
          .from(answers)
          .innerJoin(attempts, eq(answers.attemptId, attempts.id))
          .innerJoin(questions, eq(answers.questionId, questions.id))
          .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
          .where(inArray(answers.attemptId, attemptIds))
      : [];
    const typeOf = new Map(rows.map((x) => [x.number, x.type as QuestionType]));
    const pcts = done.filter((p) => p.maxScore).map((p) => (p.score ?? 0) / p.maxScore!);
    const notSubmitted =
      r.a.kind === "homework" && r.a.dueAt
        ? roster
            .filter((m) => !done.some((p) => p.userId === m.userId))
            .map((m) => {
              const p = prog.find((x) => x.userId === m.userId);
              return {
                userId: m.userId,
                name: m.name,
                state: homeworkState(
                  { startedAt: p?.startedAt.getTime() ?? null, submittedAt: null },
                  hwRule(r.a),
                  now,
                  SUBMIT_GRACE_MS,
                ),
              };
            })
        : [];
    assignments.push({
      id: r.a.id,
      title: r.title,
      slug: r.slug,
      kind: r.a.kind,
      dueAt: r.a.dueAt?.getTime() ?? null,
      notSubmitted,
      status: r.a.status,
      startedAt: r.a.startedAt.getTime(),
      submitted: done.length,
      averagePct: pcts.length ? Math.round((pcts.reduce((x, y) => x + y, 0) / pcts.length) * 100) : null,
      questions: questionStats(rows).map((s) => ({ ...s, type: typeOf.get(s.number)! })),
    });
  }
  return { id: c.id, name: c.name, code: c.code, students, groups, assignments };
}

export type StudentReport = {
  userId: string;
  name: string;
  level: number | null;
  className: string;
  classId: number;
  skillMap: SkillMap;
  mistakes: MistakeEntry[];
  classResults: { assignmentId: number; title: string; kind: "live" | "homework"; score: number | null; maxScore: number | null; leftCount: number; leftMs: number; focusLossCount: number; submittedAt: number | null }[];
};

/** One student's skill map, error log and class results; null unless the student is in one of this teacher's classes. */
export async function studentReport(db: Db, teacherId: string, classId: number, studentId: string): Promise<StudentReport | null> {
  const c = await ownedClass(db, teacherId, classId);
  if (!c || !(await isMember(db, studentId, classId))) return null;
  const [u] = await db.select({ name: users.displayName, level: users.level }).from(users).where(eq(users.id, studentId));
  const skillMap = buildSkillMap(await db.select().from(skillScores).where(eq(skillScores.userId, studentId)));
  const mistakes = await listMistakes(db, studentId, 30);
  const results = await db
    .select({ p: assignmentProgress, title: passages.title, kind: classAssignments.kind })
    .from(assignmentProgress)
    .innerJoin(classAssignments, eq(assignmentProgress.assignmentId, classAssignments.id))
    .innerJoin(passages, eq(classAssignments.passageId, passages.id))
    .where(and(eq(assignmentProgress.userId, studentId), eq(classAssignments.classId, classId)))
    .orderBy(desc(classAssignments.startedAt));
  return {
    userId: studentId,
    name: u.name,
    level: u.level,
    className: c.name,
    classId: c.id,
    skillMap,
    mistakes,
    classResults: results.map(({ p, title, kind }) => ({
      assignmentId: p.assignmentId,
      title,
      kind,
      score: p.score,
      maxScore: p.maxScore,
      leftCount: p.leftCount,
      leftMs: p.leftMs,
      focusLossCount: p.focusLossCount,
      submittedAt: p.submittedAt?.getTime() ?? null,
    })),
  };
}

// ---------- Weekly class summary (feature 32) ----------

export type WeeklySummary = {
  from: number;
  to: number;
  rows: (WeekRow & { name: string })[];
  weakestType: { type: string; accuracyPct: number; answers: number } | null;
  totals: { answers: number; activeStudents: number; homeworkSet: number };
};

/**
 * The last 7 days of the class for its teacher: per student practice and homework, and the class's weakest type.
 * `offsetMin` is the teacher's UTC offset (minutes east) so "active days" follow their calendar. Null unless the teacher owns the class.
 */
export async function weeklySummary(db: Db, teacherId: string, classId: number, now = Date.now(), offsetMin = 0): Promise<WeeklySummary | null> {
  await closeExpiredAssignments(db, now);
  const c = await ownedClass(db, teacherId, classId);
  if (!c) return null;
  const from = now - WEEK_MS;
  const roster = await db
    .select({ userId: users.id, name: users.displayName })
    .from(classMembers)
    .innerJoin(users, eq(classMembers.userId, users.id))
    .where(eq(classMembers.classId, classId))
    .orderBy(asc(users.displayName));
  const ids = roster.map((r) => r.userId);
  const since = new Date(from);
  const answerRows = ids.length
    ? await db
        .select({ userId: attempts.userId, attemptId: attempts.id, at: attempts.startedAt, correct: answers.isCorrect, type: questionGroups.type })
        .from(answers)
        .innerJoin(attempts, eq(answers.attemptId, attempts.id))
        .innerJoin(questions, eq(answers.questionId, questions.id))
        .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
        .where(and(inArray(attempts.userId, ids), gte(attempts.startedAt, since)))
    : [];
  const attemptRows = ids.length
    ? await db
        .select({ userId: attempts.userId, startedAt: attempts.startedAt, finishedAt: attempts.finishedAt })
        .from(attempts)
        .where(and(inArray(attempts.userId, ids), gte(attempts.startedAt, since)))
    : [];
  // Homework due this week (or still open): each member's state.
  const hwRows = await db
    .select()
    .from(classAssignments)
    .where(and(eq(classAssignments.classId, classId), eq(classAssignments.kind, "homework"), gte(classAssignments.dueAt, since)));
  const progress = hwRows.length
    ? await db.select().from(assignmentProgress).where(inArray(assignmentProgress.assignmentId, hwRows.map((h) => h.id)))
    : [];
  const homework = hwRows.flatMap((h) =>
    ids.map((userId) => {
      const p = progress.find((x) => x.assignmentId === h.id && x.userId === userId);
      return {
        userId,
        state: homeworkState(
          { startedAt: p?.startedAt.getTime() ?? null, submittedAt: p?.submittedAt?.getTime() ?? null },
          hwRule(h),
          now,
          SUBMIT_GRACE_MS,
        ),
      };
    }),
  );
  const weekAnswers = answerRows.map((r) => ({ userId: r.userId, attemptId: r.attemptId, at: r.at.getTime(), correct: r.correct, type: r.type }));
  const rows = weeklyRows(
    ids,
    {
      answers: weekAnswers,
      attempts: attemptRows.map((r) => ({ userId: r.userId, startedAt: r.startedAt.getTime(), finishedAt: r.finishedAt?.getTime() ?? null })),
      homework,
    },
    offsetMin,
  ).map((r, i) => ({ ...r, name: roster[i].name }));
  return {
    from,
    to: now,
    rows,
    weakestType: weakestTypeOfWeek(weekAnswers),
    totals: { answers: weekAnswers.length, activeStudents: rows.filter((r) => r.answers > 0).length, homeworkSet: hwRows.length },
  };
}

// ---------- Anonymous class statistics for students (feature 33) ----------

export type StudentClassResult = {
  assignmentId: number;
  className: string;
  title: string;
  kind: "live" | "homework";
  /** Live: when it ran. Homework: its due time. */
  at: number;
  state: HomeworkState | "closed" | "open";
  myPct: number | null;
  /** Class average in percent; null until at least 3 students submitted. Never names or other scores. */
  classAvgPct: number | null;
  submittedCount: number;
};

/** The student's recent class readings and homework (last 20 across their classes) with the anonymous class average. */
export async function studentClassResults(db: Db, userId: string, now = Date.now()): Promise<StudentClassResult[]> {
  await closeExpiredAssignments(db, now);
  const rows = await db
    .select({ a: classAssignments, className: classes.name, title: passages.title })
    .from(classMembers)
    .innerJoin(classes, eq(classMembers.classId, classes.id))
    .innerJoin(classAssignments, eq(classAssignments.classId, classes.id))
    .innerJoin(passages, eq(classAssignments.passageId, passages.id))
    .where(eq(classMembers.userId, userId))
    .orderBy(desc(classAssignments.startedAt))
    .limit(20);
  if (rows.length === 0) return [];
  const progress = await db
    .select()
    .from(assignmentProgress)
    .where(inArray(assignmentProgress.assignmentId, rows.map((r) => r.a.id)));
  return rows.map(({ a, className, title }) => {
    // Only current class members count towards the average (someone who left the class is not shown at all).
    const subs = progress.filter((p) => p.assignmentId === a.id && p.submittedAt && p.maxScore);
    const mine = progress.find((p) => p.assignmentId === a.id && p.userId === userId);
    const myPct = mine?.submittedAt && mine.maxScore ? Math.round(((mine.score ?? 0) / mine.maxScore) * 100) : null;
    const state =
      a.kind === "homework" && a.dueAt
        ? homeworkState(
            { startedAt: mine?.startedAt.getTime() ?? null, submittedAt: mine?.submittedAt?.getTime() ?? null },
            hwRule(a),
            now,
            SUBMIT_GRACE_MS,
          )
        : mine?.submittedAt
          ? ("submitted" as const)
          : a.status;
    return {
      assignmentId: a.id,
      className,
      title,
      kind: a.kind,
      at: (a.kind === "homework" ? a.dueAt : a.startedAt)?.getTime() ?? a.startedAt.getTime(),
      state,
      myPct,
      classAvgPct: anonymousAverage(subs.map((p) => (p.score ?? 0) / p.maxScore!)),
      submittedCount: subs.length,
    };
  });
}
