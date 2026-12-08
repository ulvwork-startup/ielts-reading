"use client";

import { useState } from "react";
import { DRAFT_KIND_LABELS, DRAFT_KINDS, emptyDraftQuestion, type DraftKind, type DraftQuestion } from "@/lib/upload/own-questions";

const field = "mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink";

const ANSWER_HINT: Record<DraftKind, string> = {
  tfng: "TRUE, FALSE or NOT GIVEN",
  ynng: "YES, NO or NOT GIVEN",
  mc: "Option letter, e.g. B",
  text: "Words from the text; several accepted answers with /",
  paragraph: "Paragraph letter, e.g. C",
};

/**
 * Path 1: the book's own questions and answer key, read from the photo or typed in. The uploader checks every
 * question; the app stores them as entered. Evidence is optional.
 */
export function OwnQuestionsEditor({
  paragraphCount,
  initial,
  pending,
  onSave,
}: {
  paragraphCount: number;
  initial: DraftQuestion[];
  pending: boolean;
  onSave: (questions: DraftQuestion[]) => void;
}) {
  const [qs, setQs] = useState<DraftQuestion[]>(initial.length ? initial : [emptyDraftQuestion()]);
  const [dirty, setDirty] = useState(false);
  const letters = Array.from({ length: paragraphCount }, (_, i) => String.fromCharCode(65 + i));
  const update = (i: number, patch: Partial<DraftQuestion>) => {
    setQs((all) => all.map((q, k) => (k === i ? { ...q, ...patch } : q)));
    setDirty(true);
  };

  return (
    <section aria-label="Your questions">
      <h2 className="text-lg font-semibold text-ink">Your questions</h2>
      <p className="mt-1 text-sm text-muted">
        {initial.length > 0
          ? "These were read from your file: check each question and answer against the book."
          : "Type the book's questions and its answer key."}{" "}
        The evidence sentence is optional: with it, feedback highlights where the answer is.
      </p>
      <ol className="mt-4 space-y-4">
        {qs.map((q, i) => (
          <li key={i} className="rounded-2xl border border-line bg-surface p-4" data-testid="own-question">
            <div className="flex flex-wrap items-end gap-3">
              <span className="pb-2 font-semibold text-ink">{i + 1}</span>
              <label className="text-sm font-medium text-ink">
                Type
                <select
                  value={q.kind}
                  onChange={(e) => {
                    const kind = e.target.value as DraftKind;
                    update(i, { kind, options: kind === "mc" && q.options.length < 3 ? ["", "", "", ""] : q.options });
                  }}
                  className={field}
                >
                  {DRAFT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {DRAFT_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
              {q.kind === "text" && (
                <label className="text-sm font-medium text-ink">
                  Max words
                  <select value={q.maxWords} onChange={(e) => update(i, { maxWords: Number(e.target.value) })} className={field}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
              )}
              <button
                type="button"
                className="ml-auto pb-2 text-sm text-muted hover:text-danger"
                onClick={() => {
                  setQs((all) => all.filter((_, k) => k !== i));
                  setDirty(true);
                }}
                aria-label={`Remove question ${i + 1}`}
              >
                Remove
              </button>
            </div>
            <label className="mt-3 block text-sm font-medium text-ink">
              {q.kind === "tfng" || q.kind === "ynng" || q.kind === "paragraph" ? "Statement" : "Question"}
              <textarea value={q.prompt} rows={2} onChange={(e) => update(i, { prompt: e.target.value })} className={field} />
            </label>
            {q.kind === "mc" && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {q.options.map((o, k) => (
                  <label key={k} className="text-sm font-medium text-ink">
                    Option {String.fromCharCode(65 + k)}
                    <input value={o} onChange={(e) => update(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} className={field} />
                  </label>
                ))}
                {q.options.length < 8 && (
                  <button type="button" className="justify-self-start text-sm text-muted underline" onClick={() => update(i, { options: [...q.options, ""] })}>
                    Add an option
                  </button>
                )}
              </div>
            )}
            <label className="mt-3 block text-sm font-medium text-ink">
              Answer
              <input value={q.answer} onChange={(e) => update(i, { answer: e.target.value })} placeholder={ANSWER_HINT[q.kind]} className={field} />
            </label>
            <details className="mt-3 text-sm" open={!!q.evidenceQuote}>
              <summary className="cursor-pointer text-muted">Evidence (optional)</summary>
              <div className="mt-2 flex flex-wrap gap-3">
                <label className="font-medium text-ink">
                  Paragraph
                  <select value={q.evidenceParagraph} onChange={(e) => update(i, { evidenceParagraph: e.target.value })} className={field}>
                    <option value="">–</option>
                    {letters.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </label>
                <label className="min-w-0 flex-1 font-medium text-ink">
                  Sentence from that paragraph
                  <input value={q.evidenceQuote} onChange={(e) => update(i, { evidenceQuote: e.target.value })} className={field} />
                </label>
              </div>
            </details>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          className="inline-flex h-11 items-center rounded-full border border-ink px-6 font-semibold text-ink"
          onClick={() => {
            setQs((all) => [...all, emptyDraftQuestion(all[all.length - 1]?.kind ?? "tfng")]);
            setDirty(true);
          }}
        >
          Add a question
        </button>
        <button
          type="button"
          disabled={pending}
          className="inline-flex h-11 items-center rounded-full bg-ink px-6 font-semibold text-highlight disabled:opacity-40"
          onClick={() => {
            onSave(qs);
            setDirty(false);
          }}
        >
          Save questions
        </button>
        {dirty && <span className="self-center text-sm text-muted">Unsaved changes</span>}
      </div>
    </section>
  );
}
