"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { gradeCardAction, revealCardAction } from "@/app/words/actions";
import type { ReviewAnswer, ReviewPrompt } from "@/db/vocab";
import { formatInterval, GRADE_LABELS, type Grade } from "@/lib/vocab/grades";
import { SentenceWithWord } from "./word-popover";

const GRADE_HELP: Record<Grade, string> = {
  1: "I did not remember it",
  2: "I remembered it with effort",
  3: "I remembered it",
  4: "Too easy",
};

/**
 * Vocabulary review (feature 5): each word is shown inside the passage sentence it came from.
 * The learner first tries to recall the meaning (retrieval practice), then reveals it and rates
 * how well they knew it; FSRS schedules the next review from that rating.
 */
export function ReviewSession({ cards: initialCards, dueTotal, onDone }: { cards: ReviewPrompt[]; dueTotal: number; onDone?: () => void }) {
  const router = useRouter();
  // The cards of this round: the page around it refreshes at the end, and must not swap them.
  const [cards] = useState(initialCards);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<ReviewAnswer | null>(null);
  const [remaining, setRemaining] = useState(dueTotal);
  const [log, setLog] = useState<{ word: string; grade: Grade }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (cards.length === 0) return null;

  if (index >= cards.length) {
    const known = log.filter((l) => l.grade >= 3).length;
    return (
      <section className="rounded-xl border border-accent/40 bg-surface p-6" data-testid="review-done">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Review done</h2>
        <p className="mt-1 text-muted">
          You remembered {known} of {log.length} words. {remaining > 0 ? `${remaining} more are due now.` : "Nothing else is due now."}
        </p>
        {onDone ? (
          <button type="button" onClick={onDone} className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong">
            Continue
          </button>
        ) : (
        <div className="mt-4 flex gap-3">
          {remaining > 0 && (
            <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong">
              Review the rest
            </button>
          )}
          <Link href="/passages" className="rounded-lg border border-line px-4 py-2 text-sm text-ink hover:border-accent">
            Read a passage
          </Link>
        </div>
        )}
      </section>
    );
  }

  const card = cards[index];

  const reveal = () =>
    startTransition(async () => {
      setError(null);
      try {
        setAnswer(await revealCardAction(card.id));
      } catch {
        setError("Could not load the answer.");
      }
    });

  const grade = (g: Grade) =>
    startTransition(async () => {
      setError(null);
      try {
        const r = await gradeCardAction({ id: card.id, grade: g });
        setRemaining(r.dueCount);
        window.dispatchEvent(new CustomEvent("vocab:due", { detail: r.dueCount }));
        setLog((l) => [...l, { word: card.word, grade: g }]);
        setAnswer(null);
        setIndex((i) => i + 1);
        // The counts around the review (words page) catch up once the round is over.
        if (!onDone && index + 1 >= cards.length) router.refresh();
      } catch {
        setError("Could not save your rating.");
      }
    });

  return (
    <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8" data-testid="review-card">
      <div className="mb-4 flex items-center justify-between text-sm text-muted">
        <span>
          Card {index + 1} of {cards.length}
        </span>
        {card.passageTitle && <span className="truncate">From “{card.passageTitle}”</span>}
      </div>
      <p className="font-reading text-xl leading-relaxed text-ink" data-testid="review-sentence">
        <SentenceWithWord sentence={card.sentence} word={card.surface} />
      </p>

      {!answer ? (
        <div className="mt-6">
          <p className="text-sm text-ink">
            What does <strong data-testid="review-word">{card.surface}</strong> mean in this sentence? Say it to yourself first, then check.
          </p>
          <button
            type="button"
            onClick={reveal}
            disabled={pending}
            className="mt-3 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
          >
            {pending ? "Loading…" : "Show answer"}
          </button>
        </div>
      ) : (
        <div className="mt-6" data-testid="review-answer">
          <p className="text-lg font-semibold text-ink">{answer.word}</p>
          <ol className="mt-1 space-y-1.5 text-sm">
            {answer.senses.flatMap((e) =>
              e.senses.map((s, i) => (
                <li key={i}>
                  <span className="mr-1 text-xs italic text-accent">{s.posLabel}</span>
                  <span className="text-ink">{s.definition}</span>
                </li>
              )),
            )}
          </ol>
          <p className="mt-4 text-sm text-muted">How well did you know it?</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Rate your recall">
            {([1, 2, 3, 4] as Grade[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => grade(g)}
                disabled={pending}
                title={GRADE_HELP[g]}
                className={`rounded-lg border px-3 py-2 text-sm disabled:opacity-60 ${
                  g === 3 ? "border-accent bg-accent text-surface hover:bg-accent-strong" : "border-line text-ink hover:border-accent"
                }`}
              >
                <span className="block font-medium">{GRADE_LABELS[g]}</span>
                <span className={`block text-xs ${g === 3 ? "text-surface/80" : "text-muted"}`}>{formatInterval(answer.intervals[g])}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
    </section>
  );
}
