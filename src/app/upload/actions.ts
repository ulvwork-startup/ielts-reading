"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import {
  assertUploadAllowance,
  deleteUpload,
  getUpload,
  logModelCall,
  publishUpload,
  reopenUploadText,
  saveUploadQuestions,
  saveUploadText,
  UploadError,
} from "@/db/uploads";
import { requireUserId } from "@/lib/auth/session";
import { generateUploadQuestions, uploadModels } from "@/lib/upload/models";
import { KeyRowsSchema } from "@/lib/upload/answer-key";
import { DraftQuestionsSchema } from "@/lib/upload/own-questions";
import { labelParagraphs } from "@/lib/upload/paragraphs";

// Server Functions are reachable by direct POST: every input is validated, and every call is scoped to the
// signed-in user's own uploads (src/db/uploads.ts). No revalidatePath: the editor refreshes itself.

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const Id = z.number().int().positive();

async function run<T extends object>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (err) {
    if (err instanceof UploadError) return { ok: false, error: err.message };
    if (err instanceof z.ZodError) return { ok: false, error: "That did not look right. Check the form and try again." };
    throw err;
  }
}

const TextInput = z.object({
  id: Id,
  title: z.string().max(200),
  paragraphs: z.array(z.string().max(20_000)).max(60),
  confirm: z.boolean(),
});

export async function saveTextAction(input: unknown): Promise<ActionResult> {
  const userId = await requireUserId();
  return run(async () => {
    const { id, ...rest } = TextInput.parse(input);
    await saveUploadText(getDb(), userId, id, rest);
    return {};
  });
}

export async function reopenTextAction(id: unknown): Promise<ActionResult> {
  const userId = await requireUserId();
  return run(async () => {
    await reopenUploadText(getDb(), userId, Id.parse(id));
    return {};
  });
}

const OwnInput = z.object({ id: Id, questions: DraftQuestionsSchema });

/** Path 1: the uploader's own (book) questions, saved as typed. */
export async function saveOwnQuestionsAction(input: unknown): Promise<ActionResult> {
  const userId = await requireUserId();
  return run(async () => {
    const { id, questions } = OwnInput.parse(input);
    const db = getDb();
    const u = await getUpload(db, userId, id);
    if (!u || u.questionsMode !== "own") throw new UploadError("Upload not found");
    await saveUploadQuestions(db, userId, id, questions);
    return {};
  });
}

const KeyInput = z.object({ id: Id, title: z.string().max(200), rows: KeyRowsSchema });

/** File mode (feature 35): the title and the typed answer key of a file kept as it is. */
export async function saveAnswerKeyAction(input: unknown): Promise<ActionResult> {
  const userId = await requireUserId();
  return run(async () => {
    const { id, title, rows } = KeyInput.parse(input);
    const db = getDb();
    const u = await getUpload(db, userId, id);
    if (!u || u.questionsMode !== "file") throw new UploadError("Upload not found");
    await saveUploadText(db, userId, id, { title, paragraphs: [], confirm: false });
    await saveUploadQuestions(db, userId, id, rows);
    return {};
  });
}

/** Path 2: questions written by the content model for the confirmed text. Not verified (shown as such). */
export async function generateQuestionsAction(id: unknown): Promise<ActionResult> {
  const userId = await requireUserId();
  return run(async () => {
    const db = getDb();
    const u = await getUpload(db, userId, Id.parse(id));
    if (!u || u.questionsMode !== "generated") throw new UploadError("Upload not found");
    if (u.status !== "questions") throw new UploadError("Confirm the text first.");
    await assertUploadAllowance(db, userId);
    let models: ReturnType<typeof uploadModels>;
    try {
      models = uploadModels();
    } catch (err) {
      console.error("[upload]", err instanceof Error ? err.message : err);
      throw new UploadError("Writing questions is not set up on this server yet (no content model).");
    }
    try {
      const result = await generateUploadQuestions(u.title || "My passage", labelParagraphs(u.paragraphs), { models });
      await logModelCall(db, {
        userId,
        uploadId: u.id,
        purpose: "generate_questions",
        model: result.model,
        ok: true,
        cost: result.usage.cost,
        promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
      });
      await saveUploadQuestions(db, userId, u.id, result.groups as unknown as Record<string, unknown>[]);
    } catch (err) {
      if (err instanceof UploadError) throw err;
      const message = err instanceof Error ? err.message : String(err);
      await logModelCall(db, { userId, uploadId: u.id, purpose: "generate_questions", model: models.contentModel, ok: false, error: message });
      throw new UploadError("The questions could not be written this time. Try again in a moment.");
    }
    return {};
  });
}

export async function publishAction(id: unknown): Promise<ActionResult<{ slug: string }>> {
  const userId = await requireUserId();
  return run(async () => ({ slug: await publishUpload(getDb(), userId, Id.parse(id)) }));
}

export async function deleteUploadAction(id: unknown): Promise<ActionResult> {
  const userId = await requireUserId();
  return run(async () => {
    await deleteUpload(getDb(), userId, Id.parse(id));
    return {};
  });
}
