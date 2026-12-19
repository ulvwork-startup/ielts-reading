import { z } from "zod";
import { getDb } from "@/db/client";
import { UPLOAD_QUESTION_MODES } from "@/db/schema";
import { assertFileUploadAllowance, assertUploadAllowance, createUpload, logModelCall, UploadError } from "@/db/uploads";
import { getAuth } from "@/lib/auth/auth";
import { ACCEPTED_TYPES, MAX_IMAGE_BYTES, MAX_PDF_BYTES, readUpload, uploadModels, type AcceptedType } from "@/lib/upload/models";
import { sniffType } from "@/lib/upload/sniff";

/**
 * Upload a photo, image or PDF of a passage (feature 30). A separate route, not a Server Action: Server Actions
 * stop at 1 MB, and this route checks the session and the size itself (API routes are outside src/proxy.ts, so
 * the body is not buffered there). The file goes to the vision model once; the text it reads is saved as a draft
 * for the uploader to check side by side with the original. If the model fails, the draft is still created
 * (empty) so the text can be typed in.
 */
const Mode = z.enum(UPLOAD_QUESTION_MODES);

export async function POST(req: Request) {
  const s = await getAuth().api.getSession({ headers: req.headers });
  if (!s) return Response.json({ error: "Sign in first." }, { status: 401 });
  const userId = s.user.id;

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_PDF_BYTES + 64 * 1024) return Response.json({ error: "The file is too large (8 MB at most)." }, { status: 413 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const mode = Mode.safeParse(form?.get("questions"));
  if (!(file instanceof File) || !mode.success) return Response.json({ error: "Choose a file first." }, { status: 400 });

  const bytes = Buffer.from(await file.arrayBuffer());
  const type = sniffType(bytes);
  if (!type || !(ACCEPTED_TYPES as readonly string[]).includes(type))
    return Response.json({ error: "Use a photo (JPEG, PNG, WebP) or a PDF." }, { status: 415 });
  const max = type === "application/pdf" ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
  if (bytes.length > max) return Response.json({ error: `The file is too large (${Math.round(max / 1024 / 1024)} MB at most).` }, { status: 413 });

  const db = getDb();
  const base64 = bytes.toString("base64");

  // Feature 35: a teacher keeps the file as it is (no AI reading, no model cost) and types only the answer key.
  if (mode.data === "file") {
    if ((s.user as { role?: string }).role !== "teacher")
      return Response.json({ error: "Only teachers can keep a file without reading it." }, { status: 403 });
    try {
      await assertFileUploadAllowance(db, userId);
    } catch (err) {
      if (err instanceof UploadError) return Response.json({ error: err.message }, { status: 429 });
      throw err;
    }
    const title = String(form?.get("title") ?? "").trim().slice(0, 200);
    const id = await createUpload(db, userId, { questionsMode: "file", mimeType: type, original: base64, title, paragraphs: [], questionGroups: [] });
    return Response.json({ id, read: false });
  }

  try {
    await assertUploadAllowance(db, userId);
  } catch (err) {
    if (err instanceof UploadError) return Response.json({ error: err.message }, { status: 429 });
    throw err;
  }

  let models: ReturnType<typeof uploadModels>;
  try {
    models = uploadModels();
  } catch (err) {
    console.error("[upload]", err instanceof Error ? err.message : err);
    return Response.json({ error: "Reading photos is not set up on this server yet (no vision model). Nothing was uploaded." }, { status: 503 });
  }
  let read: Awaited<ReturnType<typeof readUpload>> | null = null;
  let failure: string | null = null;
  try {
    read = await readUpload({ mimeType: type as AcceptedType, base64 }, { withQuestions: mode.data === "own", models });
  } catch (err) {
    failure = err instanceof Error ? err.message : String(err);
  }

  const id = await createUpload(db, userId, {
    questionsMode: mode.data,
    mimeType: type,
    original: base64,
    title: read?.title ?? "",
    paragraphs: read?.paragraphs ?? [],
    questionGroups: mode.data === "own" ? (read?.questions ?? []) : null,
  });
  await logModelCall(db, {
    userId,
    uploadId: id,
    purpose: "read_text",
    model: read?.model ?? models.visionModel,
    ok: !!read,
    cost: read?.usage.cost,
    promptTokens: read?.usage.promptTokens,
    completionTokens: read?.usage.completionTokens,
    error: failure ?? undefined,
  });
  return Response.json({ id, read: !!read });
}
