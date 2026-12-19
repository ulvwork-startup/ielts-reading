"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  deleteUploadAction,
  generateQuestionsAction,
  publishAction,
  reopenTextAction,
  saveOwnQuestionsAction,
  saveTextAction,
  type ActionResult,
} from "@/app/upload/actions";
import type { DraftQuestion } from "@/lib/upload/own-questions";
import { joinParagraphs, splitParagraphs } from "@/lib/upload/paragraphs";
import { OwnQuestionsEditor } from "./own-questions-editor";

export type EditorUpload = {
  id: number;
  status: "review" | "questions" | "published";
  questionsMode: "generated" | "own";
  mimeType: string | null;
  hasOriginal: boolean;
  title: string;
  paragraphs: string[];
  passageSlug: string | null;
};

const btn = "inline-flex h-11 items-center rounded-full px-6 font-semibold disabled:opacity-40";
const primary = `${btn} bg-ink text-highlight`;
const secondary = `${btn} border border-ink text-ink`;

/**
 * The uploader's check: the original file beside the text the model read (step 1), then the questions (step 2),
 * then publish. Nothing is used before the uploader confirms the text; nothing they confirm is changed.
 */
export function UploadEditor({
  upload,
  ownQuestions,
  generated,
  problems,
  remaining,
  teacher = false,
}: {
  upload: EditorUpload;
  ownQuestions: DraftQuestion[];
  generated: { count: number; types: string[] } | null;
  problems: string[];
  remaining: number;
  /** Teachers prepare class readings: they publish to use the passage in a class, not to practise it. */
  teacher?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState(upload.title);
  const [text, setText] = useState(joinParagraphs(upload.paragraphs));
  const paragraphs = splitParagraphs(text);

  function act<T>(fn: () => Promise<ActionResult<T>>, then?: (r: T) => void) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error);
      else if (then) then(r as T);
      else router.refresh();
    });
  }

  const remove = () => {
    const what = upload.status === "published" ? "this passage, your answers on it and its mistakes" : "this upload";
    if (!window.confirm(`Delete ${what}? This cannot be undone.`)) return;
    act(() => deleteUploadAction(upload.id), () => router.push("/upload"));
  };

  const step = upload.status === "review" ? 1 : upload.status === "questions" ? 2 : 3;

  return (
    <div className="mt-4">
      <ol className="flex flex-wrap gap-x-6 gap-y-1 text-sm" aria-label="Steps">
        {["Check the text", "Questions", "Practise"].map((s, i) => (
          <li key={s} className={i + 1 === step ? "font-semibold text-ink" : "text-muted"} aria-current={i + 1 === step ? "step" : undefined}>
            <span className={i + 1 === step ? "marker-full px-1" : ""}>{i + 1}. {s}</span>
          </li>
        ))}
      </ol>

      {error && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error}
        </p>
      )}

      {upload.status === "review" && (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section aria-label="Original" className="min-w-0">
            <h2 className="font-semibold text-ink">Your file</h2>
            {upload.hasOriginal ? (
              upload.mimeType === "application/pdf" ? (
                <iframe title="Original PDF" src={`/api/upload/${upload.id}/original`} className="mt-2 h-[70vh] w-full rounded border border-line" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- private file from an authenticated route, not optimisable
                <img src={`/api/upload/${upload.id}/original`} alt="The page you uploaded" className="mt-2 w-full rounded border border-line" />
              )
            ) : (
              <p className="mt-2 text-sm text-muted">The original file is no longer kept.</p>
            )}
          </section>
          <section aria-label="Text" className="min-w-0">
            <h2 className="font-semibold text-ink">The text we read</h2>
            {upload.paragraphs.length === 0 && (
              <p className="mt-1 text-sm text-muted" data-testid="read-failed">
                The text could not be read automatically. Type or paste it below.
              </p>
            )}
            <p className="mt-1 text-sm text-muted">
              Compare it with your file and fix any mistakes. Leave an empty line between paragraphs; they are lettered A, B, C…
              in order.
            </p>
            <label className="mt-3 block text-sm font-medium text-ink">
              Title
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                className="mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink"
              />
            </label>
            <label className="mt-3 block text-sm font-medium text-ink">
              Passage text
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={18}
                className="mt-1 block w-full rounded-lg border border-line bg-paper px-3 py-2 font-reading text-base leading-relaxed text-ink"
              />
            </label>
            <p className="mt-1 text-xs text-muted" data-testid="paragraph-count">
              {paragraphs.length} paragraph{paragraphs.length === 1 ? "" : "s"}
              {paragraphs.length > 26 && " (at most 26)"}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className={primary}
                disabled={pending || paragraphs.length === 0 || paragraphs.length > 26}
                onClick={() => act(() => saveTextAction({ id: upload.id, title, paragraphs, confirm: true }))}
              >
                The text is correct
              </button>
              <button
                type="button"
                className={secondary}
                disabled={pending}
                onClick={() => act(() => saveTextAction({ id: upload.id, title, paragraphs, confirm: false }))}
              >
                Save for later
              </button>
            </div>
          </section>
        </div>
      )}

      {upload.status === "questions" && (
        <div className="mt-6 space-y-6">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="font-semibold text-ink">{upload.title || "Untitled passage"}</h2>
              <button type="button" className="text-sm text-muted underline hover:text-ink" disabled={pending} onClick={() => act(() => reopenTextAction(upload.id))}>
                Edit the text
              </button>
            </div>
            <p className="mt-1 text-sm text-muted">
              {upload.paragraphs.length} paragraphs (A–{String.fromCharCode(64 + upload.paragraphs.length)}) · text confirmed
            </p>
          </section>

          {upload.questionsMode === "generated" ? (
            <section aria-label="Questions">
              <h2 className="text-lg font-semibold text-ink">Questions</h2>
              {generated && generated.count > 0 ? (
                <p className="mt-1 text-sm text-ink" data-testid="generated-summary">
                  {generated.count} questions ready: {generated.types.join(", ")}. They stay hidden until you practise, so you
                  don&apos;t see the answers first. <strong>Not verified</strong>: written by AI and not checked.
                </p>
              ) : (
                <p className="mt-1 text-sm text-muted">The app writes IELTS-style questions for your text (about a minute).</p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className={generated && generated.count > 0 ? secondary : primary}
                  disabled={pending || remaining <= 0}
                  onClick={() => act(() => generateQuestionsAction(upload.id))}
                >
                  {pending ? "Writing questions…" : generated && generated.count > 0 ? "Write new questions" : "Write questions"}
                </button>
                <span className="text-sm text-muted">{remaining > 0 ? `${remaining} left today` : "Daily limit reached"}</span>
              </div>
            </section>
          ) : (
            <OwnQuestionsEditor
              paragraphCount={upload.paragraphs.length}
              initial={ownQuestions}
              pending={pending}
              onSave={(questions) => act(() => saveOwnQuestionsAction({ id: upload.id, questions }))}
            />
          )}

          {problems.length > 0 ? (
            <ul className="space-y-1 text-sm text-muted" data-testid="publish-problems">
              {problems.map((p) => (
                <li key={p}>· {p}</li>
              ))}
            </ul>
          ) : (
            <button
              type="button"
              className={primary}
              disabled={pending}
              onClick={() => act(() => publishAction(upload.id), teacher ? undefined : (r) => router.push(`/passages/${r.slug}`))}
            >
              {teacher ? "Publish for my classes" : "Publish and practise"}
            </button>
          )}
        </div>
      )}

      {upload.status === "published" && (
        <section className="mt-6 rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-semibold text-ink">{upload.title || "Untitled passage"}</h2>
          <p className="mt-1 text-sm text-muted">Published. Only you can open it, and a class if you are a teacher and assign it. The original file was deleted.</p>
          {teacher ? (
            <>
              <p className="mt-2 text-sm text-muted">Open a class and choose “Start a reading”: it is listed under “My uploads”.</p>
              <Link href="/teach" className={`${primary} mt-4`}>
                Go to my classes
              </Link>
            </>
          ) : (
            upload.passageSlug && (
              <Link href={`/passages/${upload.passageSlug}`} className={`${primary} mt-4`}>
                Practise
              </Link>
            )
          )}
        </section>
      )}

      <div className="mt-10 border-t border-line pt-4">
        <button type="button" onClick={remove} disabled={pending} className="text-sm text-danger hover:underline">
          Delete {upload.status === "published" ? "this passage" : "this upload"}
        </button>
      </div>
    </div>
  );
}
