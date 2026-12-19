import { randomBytes } from "node:crypto";
import { and, count, desc, eq, gte, sum } from "drizzle-orm";
import { estimateDifficulty, lexicalProfile } from "../lib/content/lexical";
import { itemMarks } from "../lib/content/schema";
import { countWords } from "../lib/content/text";
import { draftQuestionProblems, draftToGroups, DraftQuestionsSchema } from "../lib/upload/own-questions";
import { labelParagraphs } from "../lib/upload/paragraphs";
import { checkUploadedStructure, UploadedPassageSchema, type UploadedPassage } from "../lib/upload/schema";
import { answerKeyProblems, answerKeyToGroups, FILE_PASSAGE_TEXT, KeyRowsSchema } from "../lib/upload/answer-key";
import type { Db } from "./client";
import { loadStoredPassage, type StoredPassage } from "./content";
import {
  classAssignments,
  classMembers,
  modelCalls,
  passages,
  questionGroups,
  questions,
  uploads,
  type UploadQuestionsMode,
  type UploadStatus,
} from "./schema";

/**
 * Own material (feature 30). Uploaded passages are stored with status "private" and an owner. They never pass
 * through upsertPassage/validatePassage/standards: the uploader is responsible for them (decision 2026-12-08),
 * so only the minimum structure the app needs to work is checked (src/lib/upload/schema.ts).
 *
 * ACCESS: every page, Server Action, tutor call and API route that opens a passage by slug for a learner goes
 * through `getReadablePassage` (or `canReadPassage`), never through a query of its own.
 */

/** Model calls (reading a file, generating questions) one user may make per day. */
export const UPLOAD_DAILY_LIMIT = Math.max(1, Number(process.env.UPLOAD_DAILY_LIMIT) || 10);
/** Uploaded passages are private and their slug is unguessable; public/sw.js never caches /passages/own-*. */
export const UPLOAD_SLUG_PREFIX = "own-";

export class UploadError extends Error {}

type PassageRef = { id: number; status: string; ownerUserId: string | null };

/**
 * THE access rule for passages: shared-bank passages (approved) are open to every signed-in learner;
 * a private (uploaded) passage only to its owner and to students of a class it was assigned to.
 * Anything else (needs_review, rejected) is closed to learners.
 */
export async function canReadPassage(db: Db, passage: PassageRef, userId: string): Promise<boolean> {
  if (passage.status === "approved") return true;
  if (passage.status !== "private") return false;
  if (passage.ownerUserId === userId) return true;
  const [row] = await db
    .select({ id: classAssignments.id })
    .from(classAssignments)
    .innerJoin(classMembers, eq(classMembers.classId, classAssignments.classId))
    .where(and(eq(classAssignments.passageId, passage.id), eq(classMembers.userId, userId)))
    .limit(1);
  return !!row;
}

export type ReadablePassage = StoredPassage & {
  /** Set for uploaded passages: book questions, generated, or a file with a typed answer key (feature 35). */
  questionsOrigin: UploadQuestionsMode | null;
  /** File passages only: the file's type ("application/pdf", "image/jpeg"...), served by /api/passage-file/[slug]. */
  fileType: string | null;
};

/** A passage the user may open (bank or own/assigned upload), or null: the same answer for "missing" and "not yours". */
export async function getReadablePassage(db: Db, slug: string, userId: string): Promise<ReadablePassage | null> {
  const p = await loadStoredPassage(db, eq(passages.slug, slug));
  if (!p || !(await canReadPassage(db, p, userId))) return null;
  if (p.status !== "private") return { ...p, questionsOrigin: null, fileType: null };
  const [u] = await db
    .select({ mode: uploads.questionsMode, mimeType: uploads.mimeType })
    .from(uploads)
    .where(eq(uploads.passageId, p.id))
    .limit(1);
  return { ...p, questionsOrigin: u?.mode ?? "own", fileType: u?.mode === "file" ? u.mimeType : null };
}

/**
 * The file of a file passage (feature 35), for anyone who may read the passage (owner, members of a class it was
 * assigned to), through the same access rule as the text. Null for anyone else, and for passages that are not files.
 */
export async function getPassageFile(db: Db, slug: string, userId: string): Promise<{ mimeType: string; bytes: Buffer } | null> {
  const [row] = await db
    .select({ id: passages.id, status: passages.status, ownerUserId: passages.ownerUserId, mode: uploads.questionsMode, mimeType: uploads.mimeType, original: uploads.original })
    .from(passages)
    .innerJoin(uploads, eq(uploads.passageId, passages.id))
    .where(eq(passages.slug, slug))
    .limit(1);
  if (!row || row.mode !== "file" || !row.original || !row.mimeType) return null;
  if (!(await canReadPassage(db, row, userId))) return null;
  return { mimeType: row.mimeType, bytes: Buffer.from(row.original, "base64") };
}

/** Files kept without AI reading (feature 35) one user may upload per day: no model cost, but storage. */
export const FILE_UPLOAD_DAILY_LIMIT = 20;

export async function assertFileUploadAllowance(db: Db, userId: string, now = new Date()) {
  const [today] = await db
    .select({ n: count() })
    .from(uploads)
    .where(and(eq(uploads.userId, userId), eq(uploads.questionsMode, "file"), gte(uploads.createdAt, startOfDay(now))));
  if ((today?.n ?? 0) >= FILE_UPLOAD_DAILY_LIMIT)
    throw new UploadError(`Daily limit reached: ${FILE_UPLOAD_DAILY_LIMIT} files a day. Try again tomorrow.`);
}

// ---------- Daily limit and cost log ----------

function startOfDay(now: Date) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function uploadUsage(db: Db, userId: string, now = new Date()) {
  const [today] = await db
    .select({ n: count() })
    .from(modelCalls)
    .where(and(eq(modelCalls.userId, userId), gte(modelCalls.createdAt, startOfDay(now))));
  const used = today?.n ?? 0;
  return { used, limit: UPLOAD_DAILY_LIMIT, remaining: Math.max(0, UPLOAD_DAILY_LIMIT - used) };
}

export async function assertUploadAllowance(db: Db, userId: string, now = new Date()) {
  if ((await uploadUsage(db, userId, now)).remaining <= 0)
    throw new UploadError(`Daily limit reached: ${UPLOAD_DAILY_LIMIT} reads or question sets a day. Try again tomorrow.`);
}

export async function logModelCall(
  db: Db,
  entry: {
    userId: string;
    uploadId: number | null;
    purpose: "read_text" | "generate_questions";
    model: string;
    ok: boolean;
    cost?: number;
    promptTokens?: number;
    completionTokens?: number;
    error?: string;
  },
) {
  await db.insert(modelCalls).values({ ...entry, cost: entry.cost ?? 0, error: entry.error?.slice(0, 500) ?? null });
}

/** Total spend on upload model calls (all users), for reporting. */
export async function uploadSpend(db: Db) {
  const [row] = await db.select({ cost: sum(modelCalls.cost), n: count() }).from(modelCalls);
  return { cost: Number(row?.cost ?? 0), calls: row?.n ?? 0 };
}

// ---------- Drafts ----------

export type UploadDraft = {
  id: number;
  status: UploadStatus;
  questionsMode: UploadQuestionsMode;
  mimeType: string | null;
  hasOriginal: boolean;
  title: string;
  paragraphs: string[];
  questionGroups: Record<string, unknown>[] | null;
  passageSlug: string | null;
  createdAt: Date;
};

export async function createUpload(
  db: Db,
  userId: string,
  input: {
    questionsMode: UploadQuestionsMode;
    mimeType: string;
    original: string;
    title: string;
    paragraphs: string[];
    questionGroups?: Record<string, unknown>[] | null;
  },
): Promise<number> {
  // File mode (feature 35) has no text to check: it starts at the answer key.
  const status = input.questionsMode === "file" ? ("questions" as const) : ("review" as const);
  const [row] = await db
    .insert(uploads)
    .values({
      userId,
      questionsMode: input.questionsMode,
      mimeType: input.mimeType,
      original: input.original,
      title: input.title.slice(0, 200),
      paragraphs: input.paragraphs,
      questionGroups: input.questionGroups ?? null,
      status,
    })
    .returning({ id: uploads.id });
  return row.id;
}

async function ownRow(db: Db, userId: string, id: number) {
  const [row] = await db
    .select({ u: uploads, slug: passages.slug })
    .from(uploads)
    .leftJoin(passages, eq(uploads.passageId, passages.id))
    .where(and(eq(uploads.id, id), eq(uploads.userId, userId)));
  return row ?? null;
}

/** The owner's draft, or null for anyone else (same answer as "missing"). */
export async function getUpload(db: Db, userId: string, id: number): Promise<UploadDraft | null> {
  const row = await ownRow(db, userId, id);
  if (!row) return null;
  const { u } = row;
  return {
    id: u.id,
    status: u.status,
    questionsMode: u.questionsMode,
    mimeType: u.mimeType,
    hasOriginal: !!u.original,
    title: u.title,
    paragraphs: u.paragraphs,
    questionGroups: u.questionGroups,
    passageSlug: row.slug,
    createdAt: u.createdAt,
  };
}

/** The original file for the side-by-side check: owner only, and only until the passage is published. */
export async function getUploadOriginal(db: Db, userId: string, id: number): Promise<{ mimeType: string; bytes: Buffer } | null> {
  const row = await ownRow(db, userId, id);
  if (!row?.u.original || !row.u.mimeType) return null;
  return { mimeType: row.u.mimeType, bytes: Buffer.from(row.u.original, "base64") };
}

export async function listUploads(db: Db, userId: string) {
  return db
    .select({
      id: uploads.id,
      status: uploads.status,
      title: uploads.title,
      questionsMode: uploads.questionsMode,
      createdAt: uploads.createdAt,
      slug: passages.slug,
    })
    .from(uploads)
    .leftJoin(passages, eq(uploads.passageId, passages.id))
    .where(eq(uploads.userId, userId))
    .orderBy(desc(uploads.createdAt), desc(uploads.id));
}

async function editable(db: Db, userId: string, id: number) {
  const row = await ownRow(db, userId, id);
  if (!row) throw new UploadError("Upload not found");
  if (row.u.status === "published") throw new UploadError("This passage is already published");
  return row.u;
}

/** Saves the uploader's corrected text. Confirming moves the upload on to its questions. Stored exactly as typed. */
export async function saveUploadText(
  db: Db,
  userId: string,
  id: number,
  input: { title: string; paragraphs: string[]; confirm: boolean },
): Promise<void> {
  await editable(db, userId, id);
  const paragraphs = input.paragraphs.filter((p) => p.trim() !== "");
  if (input.confirm && paragraphs.length === 0) throw new UploadError("Add the passage text first.");
  if (paragraphs.length > 26) throw new UploadError("At most 26 paragraphs (A–Z).");
  await db
    .update(uploads)
    .set({
      title: input.title.slice(0, 200),
      paragraphs,
      ...(input.confirm ? { status: "questions" as const } : {}),
      updatedAt: new Date(),
    })
    .where(eq(uploads.id, id));
}

/** Back to the text step (e.g. to fix a word noticed while adding questions). */
export async function reopenUploadText(db: Db, userId: string, id: number): Promise<void> {
  await editable(db, userId, id);
  await db.update(uploads).set({ status: "review", updatedAt: new Date() }).where(eq(uploads.id, id));
}

export async function saveUploadQuestions(db: Db, userId: string, id: number, groups: Record<string, unknown>[]): Promise<void> {
  await editable(db, userId, id);
  await db.update(uploads).set({ questionGroups: groups, updatedAt: new Date() }).where(eq(uploads.id, id));
}

type DraftLike = { title: string; paragraphs: string[]; questionsMode: UploadQuestionsMode; questionGroups: unknown };

/**
 * The question groups of a draft. Path 1 ("own") stores the uploader's editable questions (DraftQuestion[]) and
 * turns them into groups here; path 2 ("generated") stores the generated groups as they are.
 */
export function uploadGroups(draft: DraftLike): unknown[] {
  if (draft.questionsMode === "file") {
    const rows = KeyRowsSchema.catch([]).parse(draft.questionGroups ?? []);
    return answerKeyProblems(rows).length === 0 ? answerKeyToGroups(rows) : [];
  }
  if (draft.questionsMode === "own") return draftToGroups(DraftQuestionsSchema.catch([]).parse(draft.questionGroups ?? []));
  return Array.isArray(draft.questionGroups) ? draft.questionGroups : [];
}

/** The passage as it would be stored, from a draft (labels A, B, C... in order; text and questions unchanged). */
export function draftToPassage(draft: DraftLike, slug: string): unknown {
  return {
    slug,
    title: draft.title.trim() || "My passage",
    // A file passage keeps one placeholder paragraph: the app needs one, students see the file instead.
    paragraphs: labelParagraphs(draft.questionsMode === "file" ? [FILE_PASSAGE_TEXT] : draft.paragraphs),
    questionGroups: uploadGroups(draft),
  };
}

/** Structure problems that would stop the draft from being published (empty list = can publish). */
export function draftProblems(draft: DraftLike): string[] {
  if (draft.questionsMode === "file") {
    const key = answerKeyProblems(KeyRowsSchema.catch([]).parse(draft.questionGroups ?? []));
    if (key.length > 0) return key;
  }
  if (draft.questionsMode === "own") {
    const drafts = DraftQuestionsSchema.catch([]).parse(draft.questionGroups ?? []);
    if (drafts.length === 0) return ["Add at least one question."];
    const own = drafts.flatMap((q, i) => draftQuestionProblems(q, i + 1, draft.paragraphs.length));
    if (own.length > 0) return own;
  }
  const parsed = UploadedPassageSchema.safeParse(draftToPassage(draft, `${UPLOAD_SLUG_PREFIX}check`));
  if (!parsed.success) return parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "passage"}: ${i.message}`);
  return checkUploadedStructure(parsed.data);
}

/**
 * Stores an uploaded passage as the uploader approved it: no IELTS rules, no blind check, no evidence or
 * word-limit check, no rewriting. Only `UploadedPassageSchema` + `checkUploadedStructure` (what the app needs to run).
 */
export async function insertUploadedPassage(db: Db, ownerUserId: string, input: UploadedPassage): Promise<number> {
  const passage = UploadedPassageSchema.parse(input);
  const problems = checkUploadedStructure(passage);
  if (problems.length > 0) throw new UploadError(problems.join(" "));
  const profile = lexicalProfile(passage.paragraphs.map((p) => p.text));

  return db.transaction(async (tx) => {
    const [{ id: passageId }] = await tx
      .insert(passages)
      .values({
        slug: passage.slug,
        title: passage.title,
        track: null,
        difficulty: null,
        topic: "Own material",
        source: "uploaded",
        ownerUserId,
        paragraphs: passage.paragraphs,
        wordCount: countWords(passage.paragraphs.map((p) => p.text).join(" ")),
        status: "private",
        lexicalProfile: profile,
        estimatedDifficulty: estimateDifficulty(profile),
      })
      .returning({ id: passages.id });

    for (const [position, group] of passage.questionGroups.entries()) {
      const { type, instructions, items, ...data } = group;
      const [{ id: groupId }] = await tx
        .insert(questionGroups)
        .values({ passageId, position, type, instructions, data })
        .returning({ id: questionGroups.id });
      await tx.insert(questions).values(
        items.map((item) => {
          const itemData = Object.fromEntries(
            Object.entries(item).filter(([k]) => !["number", "skill", "evidence", "answer", "acceptedAnswers"].includes(k)),
          );
          const answer = "acceptedAnswers" in item ? { acceptedAnswers: item.acceptedAnswers } : { answer: item.answer };
          return { groupId, number: item.number, marks: itemMarks(item), skill: item.skill, data: itemData, answer, evidence: item.evidence };
        }),
      );
    }
    return passageId;
  });
}

/** Publishes a draft as a private passage and drops the original file. Returns the passage slug. */
export async function publishUpload(db: Db, userId: string, id: number): Promise<string> {
  const u = await editable(db, userId, id);
  if (u.status !== "questions") throw new UploadError("Confirm the text first.");
  const problems = draftProblems(u);
  if (problems.length > 0) throw new UploadError(problems.join(" "));
  const slug = `${UPLOAD_SLUG_PREFIX}${randomBytes(9).toString("hex")}`;
  const passageId = await insertUploadedPassage(db, userId, draftToPassage(u, slug) as UploadedPassage);
  // A file passage (feature 35) keeps its file: students read it. Otherwise the original is dropped on publish.
  const keep = u.questionsMode === "file";
  await db
    .update(uploads)
    .set({ status: "published", passageId, ...(keep ? {} : { original: null, mimeType: null }), updatedAt: new Date() })
    .where(eq(uploads.id, id));
  return slug;
}

/** Deletes a draft, or a published passage with everything attached to it (its attempts, answers, error log). */
export async function deleteUpload(db: Db, userId: string, id: number): Promise<void> {
  const row = await ownRow(db, userId, id);
  if (!row) throw new UploadError("Upload not found");
  await db.transaction(async (tx) => {
    if (row.u.passageId !== null)
      await tx.delete(passages).where(and(eq(passages.id, row.u.passageId), eq(passages.ownerUserId, userId), eq(passages.status, "private")));
    await tx.delete(uploads).where(eq(uploads.id, id));
  });
}

/** A teacher's own published uploads, for the "start a reading" list (only the owner sees them there). */
export async function ownUploadedPassages(db: Db, userId: string) {
  const rows = await db.query.passages.findMany({
    where: and(eq(passages.ownerUserId, userId), eq(passages.status, "private")),
    columns: { id: true, slug: true, title: true, wordCount: true, paragraphs: true, estimatedDifficulty: true },
    with: { questionGroups: { columns: { type: true }, with: { questions: { columns: { marks: true } } } } },
    orderBy: [desc(passages.id)],
  });
  return rows.map((p) => ({
    slug: p.slug,
    title: p.title,
    words: p.wordCount,
    estimatedBand: p.estimatedDifficulty,
    questions: p.questionGroups.reduce((n, g) => n + g.questions.reduce((m, q) => m + q.marks, 0), 0),
    types: [...new Set(p.questionGroups.map((g) => g.type))],
    preview: (p.paragraphs[0]?.text ?? "").slice(0, 280),
  }));
}
