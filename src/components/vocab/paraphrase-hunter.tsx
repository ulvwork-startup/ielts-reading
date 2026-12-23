"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { checkDrillAction, newRoundAction } from "@/app/practice/paraphrase/actions";
import type { DrillCheck, RoundDrill } from "@/db/paraphrase";
import { normalizeWord, wordSpans } from "@/lib/vocab/words";

/**
 * Paraphrase hunter (feature 7): match the question's wording to the sentence in the text that
 * says the same thing differently. Points for each hit and a bonus for a streak.
 */
export function ParaphraseHunter({ initial }: { initial: RoundDrill[] }) {
  const [round, setRound] = useState(initial);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [check, setCheck] = useState<DrillCheck | null>(null);
  const [score, setScore] = useState(0);
  const [hits, setHits] = useState(0);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (round.length === 0) return <p className="text-muted">No drills available yet: the bank needs passages with evidence.</p>;

  if (index >= round.length) {
    return (
      <section className="rounded-xl border border-accent/40 bg-surface p-6" data-testid="paraphrase-done">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Round complete</h2>
        <p className="mt-1 text-ink">
          <span data-testid="paraphrase-hits">
            {hits}/{round.length}
          </span>{" "}
          paraphrases found · <span data-testid="paraphrase-score">{score}</span> points · best streak {best}
        </p>
        <p className="mt-2 text-sm text-muted">These count towards Paraphrase recognition on your skill map.</p>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const next = await newRoundAction();
                setRound(next);
                setIndex(0);
                setScore(0);
                setHits(0);
                setStreak(0);
                setBest(0);
              })
            }
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
          >
            {pending ? "Loading…" : "New round"}
          </button>
          <Link href="/skills" className="rounded-lg border border-line px-4 py-2 text-sm text-ink hover:border-accent">
            Skill map
          </Link>
        </div>
      </section>
    );
  }

  const d = round[index];
  const choose = (i: number) => {
    if (check || pending) return;
    setPicked(i);
    setError(null);
    startTransition(async () => {
      try {
        const r = await checkDrillAction({ questionId: d.questionId, seed: d.seed, choice: i });
        setCheck(r);
        if (r.correct) {
          const s = streak + 1;
          setStreak(s);
          setBest((b) => Math.max(b, s));
          setHits((h) => h + 1);
          setScore((x) => x + 10 + Math.min(s - 1, 4) * 2);
        } else setStreak(0);
      } catch {
        setPicked(null);
        setError("Could not check. Try again.");
      }
    });
  };

  return (
    <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8" data-testid="paraphrase-drill" data-question-id={d.questionId}>
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="font-medium text-ink">
          {index + 1} / {round.length}
        </span>
        <div className="flex gap-1" aria-hidden>
          {round.map((_, i) => (
            <span key={i} className={`h-1.5 w-6 rounded ${i < index ? "bg-success" : i === index ? "bg-accent" : "bg-surface-2"}`} />
          ))}
        </div>
        <span className="ml-auto tabular-nums text-muted">
          {score} pts{streak > 1 ? ` · streak ${streak}` : ""}
        </span>
      </div>

      <p className="text-sm font-medium text-muted">The question says</p>
      <p className="mt-1 rounded-lg bg-surface-2 p-3 font-reading text-lg text-ink" data-testid="paraphrase-prompt">
        {check ? <Marked text={d.drill.prompt} shared={check.shared} /> : d.drill.prompt}
      </p>
      <p className="mt-4 text-sm text-ink">Which sentence in “{d.title}” says the same thing in other words?</p>

      <ul className="mt-2 space-y-2" role="radiogroup" aria-label="Sentences from the passage">
        {d.drill.candidates.map((c, i) => {
          const state = !check ? (picked === i ? "picked" : "idle") : i === check.correctIndex ? "right" : i === picked ? "wrong" : "idle";
          return (
            <li key={i} role="presentation">
              <button
                type="button"
                role="radio"
                aria-checked={picked === i}
                onClick={() => choose(i)}
                disabled={!!check || pending}
                data-candidate={i}
                className={`w-full rounded-lg border p-3 text-left font-reading text-[15px] leading-relaxed transition ${
                  state === "right"
                    ? "border-success bg-success/10 text-ink"
                    : state === "wrong"
                      ? "border-danger bg-danger/10 text-ink"
                      : state === "picked"
                        ? "border-accent text-ink"
                        : "border-line text-ink hover:border-accent"
                }`}
              >
                {state === "right" && <span className="mr-1 font-sans text-success">✓</span>}
                {state === "wrong" && <span className="mr-1 font-sans text-danger">✗</span>}
                {check && i === check.correctIndex ? <Marked text={c} shared={check.shared} /> : c}
              </button>
            </li>
          );
        })}
      </ul>

      {check && (
        <div className="mt-4 rounded-lg bg-surface-2 p-3 text-sm" data-testid="paraphrase-feedback">
          <p className={check.correct ? "font-medium text-success" : "font-medium text-danger"}>
            {check.correct ? "Found it." : "Not that one."} The match is in paragraph {check.paragraph}.
          </p>
          <p className="mt-1 text-muted">
            <span className="rounded bg-highlight px-1 text-ink">Highlighted</span> words appear in both. Everything else is said in different
            words: that is the paraphrase the test expects you to spot.
          </p>
          <button
            type="button"
            onClick={() => {
              setIndex((i) => i + 1);
              setPicked(null);
              setCheck(null);
            }}
            className="mt-3 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong"
          >
            {index + 1 < round.length ? "Next" : "See results"}
          </button>
        </div>
      )}
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
    </section>
  );
}

/** Highlights words shared between question and text. */
function Marked({ text, shared }: { text: string; shared: string[] }) {
  const set = new Set(shared);
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const w of wordSpans(text)) {
    if (!set.has(normalizeWord(w.word))) continue;
    out.push(text.slice(last, w.start));
    out.push(
      <mark key={w.start} className="rounded bg-highlight px-0.5 text-ink">
        {w.word}
      </mark>,
    );
    last = w.end;
  }
  out.push(text.slice(last));
  return <>{out}</>;
}
