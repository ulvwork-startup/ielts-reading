"use client";

import { useState, useTransition } from "react";
import { askTutorAction, tutorHistoryAction } from "@/app/tutor/actions";
import type { TutorTurn } from "@/db/tutor";

/** Replies are shown as plain text: drop Markdown emphasis the model sometimes adds. */
const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/(^|\s)\*(\S.*?)\*/g, "$1$2");

const STARTERS = ["Where should I look?", "Which words are the key words?", "Why is this answer right?"];

/**
 * "Ask the tutor" for one question (feature 20): Socratic hints before answering, explanations after.
 * The server makes sure no reply gives the answer away before the learner has answered.
 */
export function TutorPanel({ slug, number }: { slug: string; number: number }) {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<TutorTurn[]>([]);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && remaining === null)
      startTransition(async () => {
        const h = await tutorHistoryAction({ slug, number });
        setTurns(h.turns);
        setRemaining(h.remaining);
      });
  };

  const send = (question: string) => {
    const q = question.trim();
    if (!q || pending) return;
    setError(null);
    setText("");
    setTurns((t) => [...t, { role: "user", content: q, blocked: false }]);
    startTransition(async () => {
      const r = await askTutorAction({ slug, number, question: q });
      if (r.ok) {
        setTurns((t) => [...t, { role: "assistant", content: r.reply, blocked: r.blocked }]);
        setRemaining(r.remaining);
      } else setError(r.error);
    });
  };

  return (
    <div className={open ? "basis-full" : ""} data-testid={`tutor-${number}`}>
      <button type="button" onClick={toggle} aria-expanded={open} aria-label={open ? "Close tutor" : "Ask the tutor"} className="inline-flex h-7 items-center gap-1.5 rounded px-2 text-xs font-medium text-muted hover:bg-surface-2 hover:text-ink">
        <svg aria-hidden width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v5A1.5 1.5 0 0 1 11.5 11H7l-3 2.5V11h0.5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
        {open ? "Close" : "Tutor"}
      </button>
      {open && (
        <div className="mt-2 rounded-xl border border-line bg-surface-2 p-4 text-sm" style={{ animation: "rise 200ms var(--ease-out)" }} role="region" aria-label={`Tutor for question ${number}`}>
          <p className="text-xs text-muted">The tutor helps you think it through. It will not tell you the answer before you answer.</p>
          <ol className="mt-2 max-h-64 space-y-2 overflow-y-auto" data-testid={`tutor-turns-${number}`}>
            {turns.map((t, i) => (
              <li
                key={i}
                className={t.role === "user" ? "ml-8 rounded-lg bg-accent-soft px-3 py-2 text-ink" : "mr-8 rounded-lg bg-surface px-3 py-2 text-ink"}
                data-role={t.role}
              >
                {plain(t.content)}
                {t.blocked && <span className="mt-1 block text-xs text-muted">(A reply that gave the answer away was replaced with a hint.)</span>}
              </li>
            ))}
            {pending && turns.at(-1)?.role === "user" && <li className="mr-8 px-3 py-2 text-muted">Thinking…</li>}
          </ol>
          {turns.length === 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {STARTERS.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} disabled={pending} className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-ink hover:border-accent">
                  {s}
                </button>
              ))}
            </div>
          )}
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              placeholder="Ask about this question"
              aria-label={`Message to the tutor about question ${number}`}
              className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-ink outline-none focus:border-accent"
            />
            <button type="submit" disabled={pending || !text.trim() || remaining === 0} className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-surface disabled:opacity-60">
              Send
            </button>
          </form>
          <p className="mt-1 text-xs text-muted">
            {remaining !== null ? `${remaining} tutor messages left today.` : ""} {error && <span className="text-danger">{error}</span>}
          </p>
        </div>
      )}
    </div>
  );
}
