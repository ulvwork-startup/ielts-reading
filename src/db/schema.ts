import { relations, sql } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { LexicalProfile } from "../lib/content/lexical";
import type { Evidence, Paragraph, QuestionType, Skill } from "../lib/content/schema";
import type { GenerationRecord } from "../lib/generation/types";

/** "private" = an uploaded passage (feature 30): only its owner and the classes it is assigned to can open it. */
export const PASSAGE_STATUSES = ["approved", "needs_review", "rejected", "private"] as const;
export type PassageStatus = (typeof PASSAGE_STATUSES)[number];
/** Statuses a shared-bank passage can have (the bank never stores "private"). */
export type BankStatus = Exclude<PassageStatus, "private">;
export const PASSAGE_SOURCES = ["original", "ai_generated", "uploaded"] as const;
export type PassageSource = (typeof PASSAGE_SOURCES)[number];
import { ERROR_TYPES } from "../lib/practice/errors";

const createdAt = () =>
  integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date());

// ---------- Learners ----------

export const ROLES = ["student", "teacher"] as const;
export type Role = (typeof ROLES)[number];

/**
 * Learner profile and Better Auth user in one table (src/lib/auth/auth.ts maps `name` to `displayName`).
 * The legacy "local" row (no email) is claimed by the first account that signs up (src/db/accounts.ts).
 */
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  displayName: text("display_name").notNull(),
  email: text("email").unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  /** Profile photo (feature 36): a small JPEG data URL (shrunk in the browser), or null for the initial. */
  image: text("image"),
  role: text("role", { enum: ROLES }).notNull().default("student"),
  /** Profile (feature 36): a few lines about the person, shown to people in the same class. */
  bio: text("bio"),
  /** Profile, teachers only: school or institution. */
  school: text("school"),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`0`)
    .$onUpdateFn(() => new Date()),
  track: text("track", { enum: ["academic", "general"] }).notNull().default("academic"),
  targetBand: real("target_band"),
  examDate: text("exam_date"), // ISO date (YYYY-MM-DD)
  /** Current band on the mastery-based level path (feature 3); null until placed or started. */
  level: real("level"),
  /** Last answer id when the current level started: only later answers count towards mastering it. */
  levelStartAnswerId: integer("level_start_answer_id").notNull().default(0),
  createdAt: createdAt(),
});

// ---------- Content ----------

export const passages = sqliteTable("passages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  /** Null only for uploaded passages (feature 30): their track is unknown. */
  track: text("track", { enum: ["academic", "general"] }),
  /** Target band. Null only for uploaded passages; every shared-bank passage has one. */
  difficulty: real("difficulty"),
  topic: text("topic").notNull(),
  source: text("source", { enum: PASSAGE_SOURCES }).notNull(),
  /** The uploader of an uploaded passage (status "private"); null for the shared bank. */
  ownerUserId: text("owner_user_id").references(() => users.id, { onDelete: "cascade" }),
  paragraphs: text("paragraphs", { mode: "json" }).$type<Paragraph[]>().notNull(),
  wordCount: integer("word_count").notNull(),
  /** Only "approved" passages are shown to learners. Generated content may wait for review. */
  status: text("status", { enum: PASSAGE_STATUSES }).notNull().default("approved"),
  /** Vocabulary profile against NGSL/NAWL (feature 4). */
  lexicalProfile: text("lexical_profile", { mode: "json" }).$type<LexicalProfile>(),
  estimatedDifficulty: real("estimated_difficulty"),
  /** For AI-generated passages: models, cost, blind-verification results, review flags. */
  generation: text("generation", { mode: "json" }).$type<GenerationRecord>(),
  createdAt: createdAt(),
}, (t) => [index("passages_owner_idx").on(t.ownerUserId)]);

/** A block of questions sharing one type and one set of instructions (e.g. "Questions 1–4, T/F/NG"). */
export const questionGroups = sqliteTable(
  "question_groups",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    passageId: integer("passage_id")
      .notNull()
      .references(() => passages.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    type: text("type").$type<QuestionType>().notNull(),
    instructions: text("instructions").notNull(),
    /** Group-level data for the type (headings list, summary text, word limit...). Validated by Zod. */
    data: text("data", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  },
  (t) => [index("question_groups_passage_idx").on(t.passageId)],
);

export const questions = sqliteTable(
  "questions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    groupId: integer("group_id")
      .notNull()
      .references(() => questionGroups.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    marks: integer("marks").notNull().default(1),
    skill: text("skill").$type<Skill>().notNull(),
    /** Item prompt fields for the type (statement, options, sentence with gap...). */
    data: text("data", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    /** { answer } or { acceptedAnswers }. Kept apart from data so it is never sent to the client by accident. */
    answer: text("answer", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    evidence: text("evidence", { mode: "json" }).$type<Evidence[]>().notNull(),
    /** Difficulty on an IRT-like scale; estimated now, calibrated from real answers later (feature 1). */
    difficulty: real("difficulty"),
  },
  (t) => [index("questions_group_idx").on(t.groupId)],
);

// ---------- Practice ----------

export const attempts = sqliteTable(
  "attempts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    passageId: integer("passage_id")
      .notNull()
      .references(() => passages.id, { onDelete: "cascade" }),
    mode: text("mode", { enum: ["practice", "lesson", "placement", "mock", "class"] }).notNull(),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull(),
    finishedAt: integer("finished_at", { mode: "timestamp" }),
    score: integer("score"),
    maxScore: integer("max_score"),
  },
  (t) => [index("attempts_user_idx").on(t.userId)],
);

export const answers = sqliteTable(
  "answers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    attemptId: integer("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    questionId: integer("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    response: text("response", { mode: "json" }).$type<unknown>().notNull(),
    isCorrect: integer("is_correct", { mode: "boolean" }).notNull(),
    marksAwarded: integer("marks_awarded").notNull().default(0),
    /** 1 = guessing, 2 = unsure, 3 = sure (feature 12). */
    confidence: integer("confidence"),
    timeMs: integer("time_ms"),
    /** Learner's own explanation after a wrong answer (feature 14). */
    selfExplanation: text("self_explanation"),
    createdAt: createdAt(),
  },
  (t) => [index("answers_attempt_idx").on(t.attemptId)],
);

/** Mastery per question type or sub-skill (features 2, 3). */
export const skillScores = sqliteTable(
  "skill_scores",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** A question type (e.g. "matching_headings") or a sub-skill (e.g. "skill:inference"). */
    skill: text("skill").notNull(),
    mastery: real("mastery").notNull().default(0), // 0..1
    attemptsCount: integer("attempts_count").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [primaryKey({ columns: [t.userId, t.skill] })],
);


/** Classified mistakes that resurface later with spacing (feature 13). */
export const errorLogs = sqliteTable(
  "error_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    answerId: integer("answer_id")
      .notNull()
      .references(() => answers.id, { onDelete: "cascade" }),
    questionId: integer("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    errorType: text("error_type", { enum: ERROR_TYPES }).notNull(),
    note: text("note"),
    nextReviewAt: integer("next_review_at", { mode: "timestamp" }),
    createdAt: createdAt(),
  },
  (t) => [index("error_logs_user_idx").on(t.userId)],
);

/** Vocabulary review cards scheduled with FSRS (features 5, 6). */
export const vocabCards = sqliteTable(
  "vocab_cards",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Dictionary lemma (the card's identity per learner). */
    word: text("word").notNull(),
    /** The form the learner tapped, e.g. "studies" for the lemma "study". */
    surface: text("surface"),
    /** WordNet part of speech of the stored definition: n, v, a, r. */
    pos: text("pos"),
    definition: text("definition"),
    /** Sentence the word was met in, so it is always reviewed in context. */
    context: text("context"),
    passageId: integer("passage_id").references(() => passages.id, { onDelete: "set null" }),
    due: integer("due", { mode: "timestamp" }).notNull(),
    /** Full ts-fsrs Card state. */
    fsrs: text("fsrs", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("vocab_cards_user_word_idx").on(t.userId, t.word), index("vocab_cards_due_idx").on(t.userId, t.due)],
);

/** Every review of a vocabulary card (FSRS review log), kept for later parameter optimisation. */
export const vocabReviews = sqliteTable(
  "vocab_reviews",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    cardId: integer("card_id")
      .notNull()
      .references(() => vocabCards.id, { onDelete: "cascade" }),
    /** 1 = Again, 2 = Hard, 3 = Good, 4 = Easy */
    rating: integer("rating").notNull(),
    reviewedAt: integer("reviewed_at", { mode: "timestamp" }).notNull(),
    /** ts-fsrs review log (state before the review, scheduled days...). */
    revlog: text("revlog", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  },
  (t) => [index("vocab_reviews_card_idx").on(t.cardId)],
);

/** Progress through the question-type lessons (features 8–10). */
export const lessonProgress = sqliteTable(
  "lesson_progress",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    questionType: text("question_type").$type<QuestionType>().notNull(),
    stage: text("stage", { enum: ["example", "guided", "independent", "passed"] }).notNull().default("example"),
    bestScore: real("best_score"),
    attempts: integer("attempts").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
    passedAt: integer("passed_at", { mode: "timestamp" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.questionType] })],
);

/** Adaptive placement tests (feature 1). The server keeps the state; the browser only sees the current group. */
export type PlacementStep = {
  slug: string;
  groupIndex: number;
  type: QuestionType;
  /** Band of the passage the group came from. */
  band: number;
  attemptId: number;
  score: number;
  maxScore: number;
  /** Ability estimate (theta) and its standard error after this step. */
  theta: number;
  se: number;
  /** Each answered item with the difficulty used, so the estimate can be recomputed exactly. */
  observations: { b: number; marks: number; awarded: number }[];
};

export type PlacementCurrent = { slug: string; groupIndex: number; servedAt: number };

export const placementTests = sqliteTable(
  "placement_tests",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["in_progress", "completed", "abandoned"] }).notNull().default("in_progress"),
    seed: integer("seed").notNull(),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull(),
    finishedAt: integer("finished_at", { mode: "timestamp" }),
    /** The group being answered now; null once finished. */
    current: text("current", { mode: "json" }).$type<PlacementCurrent | null>(),
    steps: text("steps", { mode: "json" }).$type<PlacementStep[]>().notNull(),
    theta: real("theta"),
    se: real("se"),
    band: real("band"),
    bandLow: real("band_low"),
    bandHigh: real("band_high"),
    cefr: text("cefr"),
    stopReason: text("stop_reason"),
  },
  (t) => [index("placement_tests_user_idx").on(t.userId)],
);

/**
 * Reading speed and fluency drills (feature 15): timed reading (WPM), timed repeated reading,
 * skimming and scanning. A WPM reading counts only with enough comprehension.
 */
export const SPEED_KINDS = ["wpm", "repeated", "skim", "scan"] as const;
export type SpeedKind = (typeof SPEED_KINDS)[number];

export const speedRecords = sqliteTable(
  "speed_records",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    passageId: integer("passage_id").references(() => passages.id, { onDelete: "set null" }),
    kind: text("kind", { enum: SPEED_KINDS }).notNull(),
    /** Round within a repeated-reading session (1 = first read). */
    round: integer("round").notNull().default(1),
    words: integer("words").notNull().default(0),
    ms: integer("ms").notNull(),
    wpm: integer("wpm"),
    correct: integer("correct").notNull().default(0),
    total: integer("total").notNull().default(0),
    /** WPM readings count only when comprehension reached the threshold. */
    counted: integer("counted", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("speed_records_user_idx").on(t.userId, t.kind)],
);

/** Full mock tests (feature 17): the server owns the clock and the saved answers. */
export type MockPassageRef = { slug: string; offset: number; marks: number };
export type MockTiming = { perQuestionMs: Record<number, number>; perPassageMs: Record<string, number> };

export const mockTests = sqliteTable(
  "mock_tests",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["in_progress", "submitted", "abandoned"] }).notNull().default("in_progress"),
    passages: text("passages", { mode: "json" }).$type<MockPassageRef[]>().notNull(),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull(),
    deadlineAt: integer("deadline_at", { mode: "timestamp" }).notNull(),
    /** Answers saved as the learner works, keyed by global question number (1–40). */
    responses: text("responses", { mode: "json" }).$type<Record<string, string | string[]>>().notNull(),
    timing: text("timing", { mode: "json" }).$type<MockTiming>(),
    submittedAt: integer("submitted_at", { mode: "timestamp" }),
    autoSubmitted: integer("auto_submitted", { mode: "boolean" }).notNull().default(false),
    attemptIds: text("attempt_ids", { mode: "json" }).$type<number[]>(),
    score: integer("score"),
    maxScore: integer("max_score"),
    band: real("band"),
  },
  (t) => [index("mock_tests_user_idx").on(t.userId)],
);

/** Personal study plan from target band + exam date (feature 22). */
export const studyPlans = sqliteTable("study_plans", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  targetBand: real("target_band").notNull(),
  examDate: text("exam_date"),
  dailyMinutes: integer("daily_minutes").notNull(),
  plan: text("plan", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  createdAt: createdAt(),
});

/**
 * AI tutor conversation turns (feature 20). Every model call stores its cost (OpenRouter usage.cost)
 * so spending can be reported and limited.
 */
export const tutorMessages = sqliteTable(
  "tutor_messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    passageId: integer("passage_id").references(() => passages.id, { onDelete: "set null" }),
    questionNumber: integer("question_number").notNull(),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    content: text("content").notNull(),
    /** Whether the learner had already answered this question when asking (the tutor may then explain fully). */
    afterAnswer: integer("after_answer", { mode: "boolean" }).notNull().default(false),
    /** The model's reply gave the answer away and was replaced by a safe hint. */
    blocked: integer("blocked", { mode: "boolean" }).notNull().default(false),
    model: text("model"),
    cost: real("cost").notNull().default(0),
    promptTokens: integer("prompt_tokens"),
    completionTokens: integer("completion_tokens"),
    createdAt: createdAt(),
  },
  (t) => [index("tutor_messages_user_idx").on(t.userId, t.createdAt)],
);

/**
 * Coached daily sessions and weekly checkpoints (feature 25). The server keeps the whole state
 * (target, materials, results) so a session survives a reload; the browser only sees public views.
 */
export const coachSessions = sqliteTable(
  "coach_sessions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["daily", "checkpoint"] }).notNull(),
    status: text("status", { enum: ["in_progress", "completed", "abandoned"] }).notNull().default("in_progress"),
    stage: text("stage").notNull(),
    seed: integer("seed").notNull(),
    /** CoachState (src/db/coach.ts). */
    state: text("state", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull(),
    finishedAt: integer("finished_at", { mode: "timestamp" }),
  },
  (t) => [index("coach_sessions_user_idx").on(t.userId, t.startedAt)],
);

// ---------- Accounts (Better Auth; field names follow its core schema) ----------

const authTimestamps = {
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date()),
};

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ...authTimestamps,
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp" }),
    scope: text("scope"),
    password: text("password"),
    ...authTimestamps,
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  ...authTimestamps,
});

// ---------- Classes (features 26–29) ----------

export const classes = sqliteTable(
  "classes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    teacherId: text("teacher_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Join code students type in (unique, upper-case, no look-alike characters). */
    code: text("code").notNull().unique(),
    createdAt: createdAt(),
  },
  (t) => [index("classes_teacher_idx").on(t.teacherId)],
);

export const classMembers = sqliteTable(
  "class_members",
  {
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.classId, t.userId] }), index("class_members_user_idx").on(t.userId)],
);

export const ASSIGNMENT_KINDS = ["live", "homework"] as const;
export type AssignmentKind = (typeof ASSIGNMENT_KINDS)[number];

/**
 * A reading the teacher gives the class (one passage, timed). "live": started in class, one deadline for everyone
 * (startedAt + timeLimit). "homework" (feature 31): open until dueAt; each student's timer starts when they press Start.
 */
export const classAssignments = sqliteTable(
  "class_assignments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    passageId: integer("passage_id")
      .notNull()
      .references(() => passages.id, { onDelete: "cascade" }),
    timeLimitMs: integer("time_limit_ms").notNull(),
    kind: text("kind", { enum: ASSIGNMENT_KINDS }).notNull().default("live"),
    /** Homework only: no start or submission after this (plus the grace period). */
    dueAt: integer("due_at", { mode: "timestamp" }),
    status: text("status", { enum: ["open", "closed"] }).notNull().default("open"),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull(),
    closedAt: integer("closed_at", { mode: "timestamp" }),
  },
  (t) => [index("class_assignments_class_idx").on(t.classId, t.startedAt)],
);

/** One student's live state in an assignment; updated by heartbeats every few seconds. */
export const assignmentProgress = sqliteTable(
  "assignment_progress",
  {
    assignmentId: integer("assignment_id")
      .notNull()
      .references(() => classAssignments.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    currentQuestion: integer("current_question"),
    answered: integer("answered").notNull().default(0),
    /** When the student reached the current question (time spent on it). */
    questionSince: integer("question_since", { mode: "timestamp" }),
    /** "away" = page hidden, "unfocused" = visible but lost focus (e.g. an assistant overlay). */
    presence: text("presence", { enum: ["active", "away", "unfocused"] }).notNull().default("active"),
    presenceSince: integer("presence_since", { mode: "timestamp" }),
    leftCount: integer("left_count").notNull().default(0),
    leftMs: integer("left_ms").notNull().default(0),
    focusLossCount: integer("focus_loss_count").notNull().default(0),
    focusLossMs: integer("focus_loss_ms").notNull().default(0),
    lastSeenAt: integer("last_seen_at", { mode: "timestamp" }).notNull(),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull(),
    submittedAt: integer("submitted_at", { mode: "timestamp" }),
    attemptId: integer("attempt_id").references(() => attempts.id, { onDelete: "set null" }),
    score: integer("score"),
    maxScore: integer("max_score"),
  },
  (t) => [primaryKey({ columns: [t.assignmentId, t.userId] })],
);

/** Each time a student left the app or lost focus during an assignment (shown to the teacher as flags). */
export const assignmentEvents = sqliteTable(
  "assignment_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    assignmentId: integer("assignment_id")
      .notNull()
      .references(() => classAssignments.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["left", "focus_lost"] }).notNull(),
    question: integer("question"),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull(),
    durationMs: integer("duration_ms"),
  },
  (t) => [index("assignment_events_idx").on(t.assignmentId, t.userId)],
);

// ---------- Own material (feature 30) ----------

export const UPLOAD_STATUSES = ["review", "questions", "published"] as const;
export type UploadStatus = (typeof UPLOAD_STATUSES)[number];
/** "file" (feature 35): kept as the uploaded file (no AI reading); the teacher types only the answer key. */
export const UPLOAD_QUESTION_MODES = ["generated", "own", "file"] as const;
export type UploadQuestionsMode = (typeof UPLOAD_QUESTION_MODES)[number];

/**
 * An upload in progress: the original file (kept only until the passage is published, so the uploader can
 * compare it with the text that was read), then the uploader's corrected text and questions.
 * Nothing here is validated against the IELTS rules: the uploader is responsible for it (decision 2026-12-08).
 */
export const uploads = sqliteTable(
  "uploads",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** review = check the text; questions = add/check questions; published = a private passage exists. */
    status: text("status", { enum: UPLOAD_STATUSES }).notNull().default("review"),
    questionsMode: text("questions_mode", { enum: UPLOAD_QUESTION_MODES }).notNull(),
    /** "image/jpeg", "image/png", "image/webp" or "application/pdf". */
    mimeType: text("mime_type"),
    /** The original file, base64; cleared when the passage is published. */
    original: text("original"),
    title: text("title").notNull().default(""),
    /** Paragraph texts in order (labels A, B, C... are given on publish). */
    paragraphs: text("paragraphs", { mode: "json" }).$type<string[]>().notNull(),
    /**
     * Questions. Path 1 (questionsMode "own"): the uploader's editable questions (DraftQuestion[], src/lib/upload/own-questions.ts),
     * turned into groups on publish. Path 2 ("generated"): generated groups in the content-contract shape.
     */
    questionGroups: text("question_groups", { mode: "json" }).$type<Record<string, unknown>[]>(),
    passageId: integer("passage_id").references(() => passages.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [index("uploads_user_idx").on(t.userId, t.createdAt), index("uploads_passage_idx").on(t.passageId)],
);

/** Every model call made for an upload (reading the file, generating questions), with its cost; the daily limit counts these. */
export const modelCalls = sqliteTable(
  "model_calls",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    uploadId: integer("upload_id").references(() => uploads.id, { onDelete: "set null" }),
    purpose: text("purpose", { enum: ["read_text", "generate_questions"] }).notNull(),
    model: text("model").notNull(),
    ok: integer("ok", { mode: "boolean" }).notNull(),
    cost: real("cost").notNull().default(0),
    promptTokens: integer("prompt_tokens"),
    completionTokens: integer("completion_tokens"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("model_calls_user_idx").on(t.userId, t.createdAt)],
);

// ---------- Relations (for db.query) ----------

export const passagesRelations = relations(passages, ({ many }) => ({
  questionGroups: many(questionGroups),
}));

export const questionGroupsRelations = relations(questionGroups, ({ one, many }) => ({
  passage: one(passages, { fields: [questionGroups.passageId], references: [passages.id] }),
  questions: many(questions),
}));

export const questionsRelations = relations(questions, ({ one }) => ({
  group: one(questionGroups, { fields: [questions.groupId], references: [questionGroups.id] }),
}));
