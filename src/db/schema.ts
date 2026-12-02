import { relations } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { LexicalProfile } from "../lib/content/lexical";
import type { Evidence, Paragraph, QuestionType, Skill } from "../lib/content/schema";
import type { GenerationRecord } from "../lib/generation/types";

export const PASSAGE_STATUSES = ["approved", "needs_review", "rejected"] as const;
export type PassageStatus = (typeof PASSAGE_STATUSES)[number];
import { ERROR_TYPES } from "../lib/practice/errors";

const createdAt = () =>
  integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date());

// ---------- Learners ----------

/** Single local profile for now ("local"); real auth comes later. */
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  displayName: text("display_name").notNull(),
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
  track: text("track", { enum: ["academic", "general"] }).notNull(),
  difficulty: real("difficulty").notNull(),
  topic: text("topic").notNull(),
  source: text("source", { enum: ["original", "ai_generated"] }).notNull(),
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
});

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
    mode: text("mode", { enum: ["practice", "lesson", "placement", "mock"] }).notNull(),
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
