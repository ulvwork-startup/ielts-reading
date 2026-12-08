import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  applyPresence,
  liveStatus,
  makeClassCode,
  normalizeClassCode,
  presenceTotals,
  questionStats,
  weakestGroups,
  type LiveStatus,
  type Presence,
  type QuestionStat,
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
 * Classroom mode (features 26–29). Every exported function takes the acting user's id and checks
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

export type ClassSummary = { id: number; name: string; code: string; students: number; openAssignmentId: number | null };

export async function createClass(db: Db, teacherId: string, name: string): Promise<ClassSummary> {
  await requireTeacher(db, teacherId);
  const clean = name.trim().slice(0, 80);
  if (!clean) throw new ClassAccessError("Give the class a name");
  for (let i = 0; i < 10; i++) {
    const code = makeClassCode();
    const [row] = await db.insert(classes).values({ teacherId, name: clean, code }).onConflictDoNothing().returning();
    if (row) return { id: row.id, name: row.name, code: row.code, students: 0, openAssignmentId: null };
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
    .select({ id: classAssignments.id, classId: classAssignments.classId })
    .from(classAssignments)
    .where(and(inArray(classAssignments.classId, ids), eq(classAssignments.status, "open")));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    code: r.code,
    students: members.filter((m) => m.classId === r.id).length,
    openAssignmentId: open.find((o) => o.classId === r.id)?.id ?? null,
  }));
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
    .where(and(eq(classAssignments.status, "open"), sql`${deadlineSec} < ${cutoff}`));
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
    // One reading at a time per class: starting a new one closes the previous one.
    await tx
      .update(classAssignments)
      .set({ status: "closed", closedAt: now })
      .where(and(eq(classAssignments.classId, c.id), eq(classAssignments.status, "open")));
    const [row] = await tx
      .insert(classAssignments)
      .values({ classId: c.id, passageId: passage.id, timeLimitMs: minutes * 60_000, startedAt: now })
      .returning({ id: classAssignments.id });
    return row;
  });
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
  startedAt: number;
  timeLimitMs: number;
  status: "open" | "closed";
  submitted: boolean;
};

/** Open readings in the student's classes that they haven't submitted yet. */
export async function pendingAssignments(db: Db, userId: string): Promise<StudentAssignment[]> {
  await closeExpiredAssignments(db);
  const rows = await db
    .select({ a: classAssignments, className: classes.name, slug: passages.slug, title: passages.title, submittedAt: assignmentProgress.submittedAt })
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
    .filter((r) => !r.submittedAt)
    .map((r) => ({
      id: r.a.id,
      className: r.className,
      slug: r.slug,
      title: r.title,
      startedAt: r.a.startedAt.getTime(),
      timeLimitMs: r.a.timeLimitMs,
      status: r.a.status,
      submitted: false,
    }));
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
    .select({ submittedAt: assignmentProgress.submittedAt })
    .from(assignmentProgress)
    .where(and(eq(assignmentProgress.assignmentId, assignmentId), eq(assignmentProgress.userId, userId)));
  return {
    id: row.a.id,
    className: row.className,
    slug: row.slug,
    title: row.title,
    startedAt: row.a.startedAt.getTime(),
    timeLimitMs: row.a.timeLimitMs,
    status: row.a.status,
    submitted: Boolean(p?.submittedAt),
  };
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
  // A closed assignment still accepts the answers of a student whose time ran out moments ago.
  if (a.status !== "open" && Date.now() > a.startedAt + a.timeLimitMs + SUBMIT_GRACE_MS) throw new ClassAccessError("This reading is closed");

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
    status: "open" | "closed";
    startedAt: number;
    submitted: number;
    averagePct: number | null;
    questions: (QuestionStat & { type: QuestionType })[];
  }[];
};

/** Class overview for the teacher: mastery per student and type, weakest-type groups, per-question results. */
export async function classAnalytics(db: Db, teacherId: string, classId: number): Promise<ClassAnalytics | null> {
  await closeExpiredAssignments(db);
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
    assignments.push({
      id: r.a.id,
      title: r.title,
      slug: r.slug,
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
  classResults: { assignmentId: number; title: string; score: number | null; maxScore: number | null; leftCount: number; leftMs: number; focusLossCount: number; submittedAt: number | null }[];
};

/** One student's skill map, error log and class results; null unless the student is in one of this teacher's classes. */
export async function studentReport(db: Db, teacherId: string, classId: number, studentId: string): Promise<StudentReport | null> {
  const c = await ownedClass(db, teacherId, classId);
  if (!c || !(await isMember(db, studentId, classId))) return null;
  const [u] = await db.select({ name: users.displayName, level: users.level }).from(users).where(eq(users.id, studentId));
  const skillMap = buildSkillMap(await db.select().from(skillScores).where(eq(skillScores.userId, studentId)));
  const mistakes = await listMistakes(db, studentId, 30);
  const results = await db
    .select({ p: assignmentProgress, title: passages.title })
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
    classResults: results.map(({ p, title }) => ({
      assignmentId: p.assignmentId,
      title,
      score: p.score,
      maxScore: p.maxScore,
      leftCount: p.leftCount,
      leftMs: p.leftMs,
      focusLossCount: p.focusLossCount,
      submittedAt: p.submittedAt?.getTime() ?? null,
    })),
  };
}
