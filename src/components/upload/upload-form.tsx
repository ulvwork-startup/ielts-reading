"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Long side of a photo after shrinking in the browser: enough for a model to read print, small enough to send fast. */
const MAX_SIDE = 2000;

/** Shrinks a photo to JPEG (long side ≤ 2000 px). PDFs and anything the browser cannot decode are sent as they are. */
async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

/** `teacher`: may also keep a file as it is, without AI reading (feature 35). */
export function UploadForm({ remaining, limit, teacher = false }: { remaining: number; limit: number; teacher?: boolean }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<"generated" | "own" | "file">("generated");
  const [title, setTitle] = useState("");
  const keepFile = mode === "file";
  const [agreed, setAgreed] = useState(false);
  const [status, setStatus] = useState<"idle" | "shrinking" | "reading">("idle");
  const [error, setError] = useState<string | null>(null);
  const busy = status !== "idle";
  const input = useRef<HTMLInputElement>(null);
  const consent = useRef<HTMLInputElement>(null);
  // A file picked or a box ticked before the page finished loading (slow phone) fired no React change event: pick them up.
  useEffect(() => {
    const picked = input.current?.files?.[0];
    if (picked) setFile(picked);
    if (consent.current?.checked) setAgreed(true);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !agreed) return;
    setError(null);
    setStatus("shrinking");
    const body = new FormData();
    const blob = await shrink(file);
    body.append("file", blob, blob === file ? file.name : "photo.jpg");
    body.append("questions", mode);
    if (keepFile) body.append("title", title);
    setStatus("reading");
    try {
      const res = await fetch("/api/upload", { method: "POST", body });
      const data = (await res.json().catch(() => ({}))) as { id?: number; error?: string };
      if (!res.ok || !data.id) {
        setError(data.error ?? "The upload did not go through. Try again.");
        setStatus("idle");
        return;
      }
      router.push(`/upload/${data.id}`);
    } catch {
      setError("No connection. Try again when you are online.");
      setStatus("idle");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" aria-label="Upload a passage">
      <div>
        <label htmlFor="upload-file" className="block font-semibold text-ink">
          Photo or PDF of the passage
        </label>
        <p className="text-sm text-muted">One page per photo works best. On a phone you can take the photo now.</p>
        <input
          ref={input}
          id="upload-file"
          name="file"
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="mt-2 block w-full text-sm text-ink file:mr-3 file:h-10 file:rounded-full file:border-0 file:bg-surface-2 file:px-4 file:font-medium file:text-ink"
        />
      </div>

      {teacher && (
        <fieldset>
          <legend className="font-semibold text-ink">Turn it into text?</legend>
          <label className="mt-2 flex items-start gap-2 text-sm text-ink">
            <input type="radio" name="keep" checked={!keepFile} onChange={() => setMode("generated")} className="mt-1" />
            <span>
              <strong>Yes, read the text.</strong> AI reads the page into text you check; students then get tap-a-word,
              evidence feedback and the tutor.
            </span>
          </label>
          <label className="mt-2 flex items-start gap-2 text-sm text-ink">
            <input type="radio" name="keep" checked={keepFile} onChange={() => setMode("file")} className="mt-1" data-testid="keep-file" />
            <span>
              <strong>No, keep it as a file.</strong> Students read your PDF or photo as it is and answer on an answer sheet
              in the app. You type only the answer key, and the app marks it. No AI, no daily read limit.
            </span>
          </label>
        </fieldset>
      )}

      {keepFile && (
        <label className="block text-sm font-medium text-ink">
          Title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder="e.g. Cambridge 18, Test 2, Passage 1"
            className="mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink focus:border-accent focus:outline-none"
          />
        </label>
      )}

      {!keepFile && (
      <fieldset>
        <legend className="font-semibold text-ink">Questions</legend>
        <label className="mt-2 flex items-start gap-2 text-sm text-ink">
          <input type="radio" name="questions" value="generated" checked={mode === "generated"} onChange={() => setMode("generated")} className="mt-1" />
          <span>
            <strong>Write questions for me.</strong> The app writes IELTS-style questions for the text. They are not checked
            by a second model or a person, so they are marked &ldquo;not verified&rdquo;.
          </span>
        </label>
        <label className="mt-2 flex items-start gap-2 text-sm text-ink">
          <input type="radio" name="questions" value="own" checked={mode === "own"} onChange={() => setMode("own")} className="mt-1" />
          <span>
            <strong>I have the book&apos;s questions.</strong> Include the question pages and answer key in the photo or PDF,
            or type them in afterwards. You check every question and answer.
          </span>
        </label>
      </fieldset>
      )}

      <div className="border-l-4 border-warn px-3 py-1 text-sm text-ink" data-testid="upload-warning">
        {keepFile ? (
          <p>
            <strong>Before you upload:</strong> the file is stored as it is and shown to the students of a class you assign it
            to. Don&apos;t upload anything with personal details. It is never added to the app&apos;s shared bank.
          </p>
        ) : (
          <p>
            <strong>Before you upload:</strong> your file is sent to an AI model (through OpenRouter) to read the text. Don&apos;t
            upload anything with personal details. The passage stays private to you (and to a class you assign it to) and is
            never added to the app&apos;s shared bank.
          </p>
        )}
        <p className="mt-1">
          You are responsible for what you upload: use material you are allowed to copy for your own study. The app does
          not check or change your text or your answer key.
        </p>
        <label className="mt-2 flex items-start gap-2 font-medium">
          <input ref={consent} type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1" />I understand
        </label>
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={!file || !agreed || busy || (!keepFile && remaining <= 0)}
          className="inline-flex h-11 items-center rounded-full bg-ink px-6 font-semibold text-highlight disabled:opacity-40"
        >
          {status === "shrinking"
            ? "Preparing…"
            : status === "reading"
              ? keepFile
                ? "Uploading…"
                : "Reading the text…"
              : keepFile
                ? "Upload file"
                : "Upload and read"}
        </button>
        {!keepFile && (
          <span className="text-sm text-muted" data-testid="upload-remaining">
            {remaining > 0 ? `${remaining} of ${limit} reads left today` : `Daily limit reached (${limit}). Try again tomorrow.`}
          </span>
        )}
      </div>
    </form>
  );
}
