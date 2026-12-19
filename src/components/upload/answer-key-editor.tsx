"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteUploadAction, publishAction, saveAnswerKeyAction, type ActionResult } from "@/app/upload/actions";
import {
  answerKeyProblems,
  choiceKeys,
  emptyKeyRow,
  KEY_KIND_LABELS,
  KEY_KINDS,
  MAX_CHOICES,
  MAX_KEY_ROWS,
  MIN_CHOICES,
  type KeyKind,
  type KeyRow,
} from "@/lib/upload/answer-key";
import { FileViewer } from "./file-viewer";

const btn = "inline-flex h-11 items-center rounded-full px-6 font-semibold disabled:opacity-40";
const primary = `${btn} bg-ink text-highlight`;
const secondary = `${btn} border border-ink text-ink`;
const field = "rounded-lg border border-line bg-surface px-2 py-1.5 text-sm text-ink focus:border-accent focus:outline-none";

/**
 * File mode (feature 35): the teacher's file beside the answer key they type, one row per question. Publishing makes
 * a private passage for their classes; students read the file and answer on an answer sheet that the app marks.
 */
export function AnswerKeyEditor({
  upload,
}: {
  upload: { id: number; status: "review" | "questions" | "published"; mimeType: string | null; hasOriginal: boolean; title: string; rows: KeyRow[] };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(true);
  const [title, setTitle] = useState(upload.title);
  const [rows, setRows] = useState<KeyRow[]>(upload.rows.length ? upload.rows : Array.from({ length: 5 }, () => emptyKeyRow()));
  const problems = answerKeyProblems(rows);
  const published = upload.status === "published";

  function act<T>(fn: () => Promise<ActionResult<T>>, then?: (r: T) => void) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error);
      else if (then) then(r as T);
      else router.refresh();
    });
  }
  const edit = (i: number, patch: Partial<KeyRow>) => {
    setSaved(false);
    setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  };
  const add = (n: number) => {
    setSaved(false);
    // New rows copy the last row's kind and list: answer keys usually come in runs of one type.
    setRows((rs) => {
      const last = rs.at(-1) ?? emptyKeyRow();
      return [...rs, ...Array.from({ length: Math.min(n, MAX_KEY_ROWS - rs.length) }, () => ({ ...last, answer: "" }))];
    });
  };
  const save = (then?: () => void) =>
    act(
      () => saveAnswerKeyAction({ id: upload.id, title, rows }),
      () => {
        setSaved(true);
        if (then) then();
        else router.refresh();
      },
    );
  const remove = () => {
    if (!window.confirm(`Delete ${published ? "this passage and your students' answers on it" : "this upload"}? This cannot be undone.`)) return;
    act(() => deleteUploadAction(upload.id), () => router.push("/upload"));
  };

  return (
    <div className="mt-4 grid gap-8 lg:grid-cols-2">
      <section aria-label="Your file" className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
        <h2 className="font-semibold text-ink">Your file</h2>
        <div className="mt-2">
          {upload.hasOriginal && upload.mimeType ? (
            <FileViewer src={`/api/upload/${upload.id}/original`} type={upload.mimeType} title={title || "Your file"} />
          ) : (
            <p className="text-sm text-muted">The file is missing.</p>
          )}
        </div>
      </section>

      <section aria-label="Answer key" className="space-y-5">
        {published ? (
          <div className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="font-semibold text-ink">{upload.title || "Untitled file"}</h2>
            <p className="mt-1 text-sm text-muted">
              Ready: {rows.length} question{rows.length === 1 ? "" : "s"}. Only you can open it, and the students of a class
              you give it to. Open a class and choose “Start a reading” or “Set homework”: it is listed under “My uploads”.
            </p>
            <Link href="/teach" className={`${primary} mt-4`}>
              Go to my classes
            </Link>
          </div>
        ) : (
          <>
            <label className="block text-sm font-medium text-ink">
              Title
              <input
                value={title}
                maxLength={200}
                onChange={(e) => {
                  setSaved(false);
                  setTitle(e.target.value);
                }}
                placeholder="e.g. Cambridge 18, Test 2, Passage 1"
                className={`mt-1 block w-full ${field} py-2`}
              />
            </label>
            <div>
              <h2 className="font-semibold text-ink">Answer key</h2>
              <p className="text-sm text-muted">
                One row per question, in the order of the file. Students see only the question numbers and pick or type their
                answers; the questions themselves stay on the file. For words, separate accepted answers with “/”.
              </p>
            </div>
            <ol className="space-y-2" data-testid="answer-key-rows">
              {rows.map((row, i) => (
                <KeyRowEditor key={i} n={i + 1} row={row} onChange={(patch) => edit(i, patch)} onRemove={rows.length > 1 ? () => {
                  setSaved(false);
                  setRows((rs) => rs.filter((_, k) => k !== i));
                } : undefined} />
              ))}
            </ol>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="text-sm font-medium text-accent hover:underline disabled:opacity-40" disabled={rows.length >= MAX_KEY_ROWS} onClick={() => add(1)}>
                + 1 question
              </button>
              <button type="button" className="text-sm font-medium text-accent hover:underline disabled:opacity-40" disabled={rows.length >= MAX_KEY_ROWS} onClick={() => add(5)}>
                + 5 questions
              </button>
            </div>

            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            {problems.length > 0 && (
              <ul className="space-y-1 text-sm text-muted" data-testid="publish-problems">
                {problems.slice(0, 6).map((p) => (
                  <li key={p}>· {p}</li>
                ))}
                {problems.length > 6 && <li>· and {problems.length - 6} more</li>}
              </ul>
            )}
            <div className="flex flex-wrap gap-3">
              <button type="button" className={secondary} disabled={pending || saved} onClick={() => save()}>
                {saved ? "Saved" : "Save"}
              </button>
              <button
                type="button"
                className={primary}
                disabled={pending || problems.length > 0}
                onClick={() => save(() => act(() => publishAction(upload.id)))}
              >
                Publish for my classes
              </button>
            </div>
          </>
        )}
        <div className="border-t border-line pt-4">
          <button type="button" onClick={remove} disabled={pending} className="text-sm text-danger hover:underline">
            Delete {published ? "this passage" : "this upload"}
          </button>
        </div>
      </section>
    </div>
  );
}

function KeyRowEditor({ n, row, onChange, onRemove }: { n: number; row: KeyRow; onChange: (patch: Partial<KeyRow>) => void; onRemove?: () => void }) {
  const keys = choiceKeys(row.style, row.choices);
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-2.5" data-testid={`key-row-${n}`}>
      <span className="w-7 text-right font-semibold tabular-nums text-ink">{n}</span>
      <select
        aria-label={`Question ${n} type`}
        value={row.kind}
        onChange={(e) => onChange({ kind: e.target.value as KeyKind, answer: "" })}
        className={field}
      >
        {KEY_KINDS.map((k) => (
          <option key={k} value={k}>
            {KEY_KIND_LABELS[k]}
          </option>
        ))}
      </select>

      {(row.kind === "tfng" || row.kind === "ynng") && (
        <select aria-label={`Question ${n} answer`} value={row.answer} onChange={(e) => onChange({ answer: e.target.value })} className={field}>
          <option value="">Answer…</option>
          {(row.kind === "tfng" ? ["TRUE", "FALSE", "NOT GIVEN"] : ["YES", "NO", "NOT GIVEN"]).map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      )}

      {row.kind === "choice" && (
        <>
          <select
            aria-label={`Question ${n} list`}
            value={`${row.style}:${row.choices}`}
            onChange={(e) => {
              const [style, count] = e.target.value.split(":");
              onChange({ style: style as KeyRow["style"], choices: Number(count), answer: "" });
            }}
            className={field}
          >
            {(["letters", "roman"] as const).flatMap((style) =>
              Array.from({ length: MAX_CHOICES - MIN_CHOICES + 1 }, (_, k) => k + MIN_CHOICES).map((c) => {
                const ks = choiceKeys(style, c);
                return (
                  <option key={`${style}:${c}`} value={`${style}:${c}`}>
                    {ks[0]}–{ks[ks.length - 1]}
                  </option>
                );
              }),
            )}
          </select>
          <select aria-label={`Question ${n} answer`} value={row.answer} onChange={(e) => onChange({ answer: e.target.value })} className={field}>
            <option value="">Answer…</option>
            {keys.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </>
      )}

      {row.kind === "words" && (
        <>
          <input
            aria-label={`Question ${n} answer`}
            value={row.answer}
            onChange={(e) => onChange({ answer: e.target.value })}
            placeholder="e.g. solar power / solar energy"
            className={`${field} min-w-0 flex-1`}
          />
          <select aria-label={`Question ${n} word limit`} value={row.maxWords} onChange={(e) => onChange({ maxWords: Number(e.target.value) })} className={field}>
            {[1, 2, 3, 4, 5].map((w) => (
              <option key={w} value={w}>
                max {w} word{w === 1 ? "" : "s"}
              </option>
            ))}
          </select>
        </>
      )}

      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Remove question ${n}`} className="ml-auto px-2 text-muted hover:text-danger">
          ×
        </button>
      )}
    </li>
  );
}
