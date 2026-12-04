import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { listMistakes, type MistakeEntry } from "@/db/practice";
import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";
import { ERROR_TYPE_LABELS, ERROR_TYPES, type ErrorType } from "@/lib/practice/errors";
import { requireUserId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "My mistakes" };

export default function MistakesPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-reading text-3xl font-semibold text-ink">My mistakes</h1>
      <p className="mt-1 text-muted">
        Every wrong answer is kept here with the reason you gave. Similar questions will come back for review later.
      </p>
      <Suspense fallback={<div className="mt-8 h-40 animate-pulse rounded-xl bg-surface-2" />}>
        <MistakeList />
      </Suspense>
    </div>
  );
}

async function MistakeList() {
  await connection();
  const mistakes = await listMistakes(getDb(), (await requireUserId()));

  if (mistakes.length === 0) {
    return (
      <p className="mt-8 rounded-xl border border-dashed border-line p-8 text-center text-muted">
        No mistakes yet.{" "}
        <Link href="/passages" className="text-accent hover:underline">
          Practise a passage
        </Link>{" "}
        and anything you miss will appear here.
      </p>
    );
  }

  // Spaced retry (feature 13): mistakes come back after a day; answering them again is retrieval practice.
  const now = new Date();
  const due = new Map<string, { title: string; numbers: number[] }>();
  for (const m of mistakes)
    if (m.nextReviewAt && m.nextReviewAt <= now) {
      const e = due.get(m.passageSlug) ?? { title: m.passageTitle, numbers: [] };
      if (!e.numbers.includes(m.number)) e.numbers.push(m.number);
      due.set(m.passageSlug, e);
    }

  const counts = new Map<ErrorType, number>();
  for (const m of mistakes) counts.set(m.errorType, (counts.get(m.errorType) ?? 0) + 1);

  return (
    <>
      {due.size > 0 && (
        <section className="mt-6 rounded-xl border border-accent/40 bg-surface p-5" data-testid="mistakes-due">
          <h2 className="font-semibold text-ink">Ready to retry</h2>
          <p className="mt-1 text-sm text-muted">Answer these again before you look at the solutions below. A question leaves this list once you get it right.</p>
          <ul className="mt-3 space-y-1.5 text-sm">
            {[...due.entries()].map(([slug, e]) => (
              <li key={slug} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-ink">
                  {e.title} <span className="text-muted">· question {e.numbers.sort((a, b) => a - b).join(", ")}</span>
                </span>
                <Link href={`/passages/${slug}`} className="rounded-lg border border-line px-3 py-1 text-sm text-ink hover:border-accent">
                  Retry
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="mt-6 rounded-xl border border-line bg-surface p-5" aria-label="Mistakes by reason">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">By reason</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {ERROR_TYPES.filter((t) => counts.has(t)).map((t) => (
            <li key={t} className="flex items-center justify-between rounded-md bg-surface-2 px-3 py-2 text-sm">
              <span>{ERROR_TYPE_LABELS[t]}</span>
              <span className="font-semibold tabular-nums">{counts.get(t)}</span>
            </li>
          ))}
        </ul>
      </section>

      <ul className="mt-6 space-y-3" data-testid="mistakes">
        {mistakes.map((m) => (
          <MistakeCard key={m.id} m={m} />
        ))}
      </ul>
    </>
  );
}

function MistakeCard({ m }: { m: MistakeEntry }) {
  return (
    <li className="rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <Link href={`/passages/${m.passageSlug}`} className="font-medium text-accent hover:underline">
          {m.passageTitle}
        </Link>
        <span>Question {m.number}</span>
        <span>{QUESTION_TYPE_LABELS[m.type]}</span>
        <span className="ml-auto rounded-full bg-accent-soft px-2 py-0.5 text-accent-strong">
          {ERROR_TYPE_LABELS[m.errorType]}
        </span>
      </div>
      <p className="mt-2 text-ink">{m.prompt}</p>
      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span className="text-muted">
          You answered: <span className="text-danger">{m.response}</span>
        </span>
        <span className="text-muted">
          Correct: <span className="font-medium text-success">{m.correctAnswer}</span>
        </span>
      </div>
      {m.evidence.length > 0 && (
        <p className="mt-2 border-l-2 border-success pl-3 font-reading text-sm text-ink">
          <span className="mr-1 font-sans text-xs font-bold text-accent">{m.evidence[0].paragraph}</span>“
          {m.evidence[0].quote}”
        </p>
      )}
      {m.note && (
        <p className="mt-2 rounded-md bg-surface-2 px-3 py-2 text-sm">
          <span className="text-xs font-semibold text-muted">Your explanation: </span>
          {m.note}
        </p>
      )}
    </li>
  );
}
