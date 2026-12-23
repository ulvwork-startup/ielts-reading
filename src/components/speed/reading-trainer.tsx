"use client";

import { radioKeys } from "@/lib/ui/radio-keys";
import { useEffect, useRef, useState, useTransition } from "react";
import { newReadingAction, submitReadingAction } from "@/app/practice/speed/actions";
import { QuestionGroupPractice } from "@/components/practice/question-inputs";
import type { ReadingMaterial, ReadingResult } from "@/db/speed";
import { isAnswered } from "@/lib/practice/grading";
import { formatDuration } from "@/lib/practice/summary";
import type { ItemResponse } from "@/lib/practice/types";
import { COMPREHENSION_THRESHOLD, MAX_READING_WPM, MAX_ROUNDS, speedLabel, TARGET_WPM, wpmOf } from "@/lib/speed/speed";

type Phase = "ready" | "reading" | "between" | "questions" | "done";

/**
 * Timed reading (WPM) and timed repeated reading (feature 15). The text is hidden before the
 * comprehension questions: speed only counts with understanding.
 */
export function ReadingTrainer({ initial }: { initial: ReadingMaterial | null }) {
  const [material, setMaterial] = useState(initial);
  const [mode, setMode] = useState<"wpm" | "repeated">("wpm");
  const [phase, setPhase] = useState<Phase>("ready");
  const [rounds, setRounds] = useState<number[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [responses, setResponses] = useState<Record<number, ItemResponse>>({});
  const [result, setResult] = useState<ReadingResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phase !== "reading") return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [phase]);

  if (!material) return <p className="text-muted">No passage with enough comprehension questions was found.</p>;

  const startRound = () => {
    const t = Date.now();
    setStartedAt(t);
    setNow(t);
    setPhase("reading");
    topRef.current?.scrollIntoView();
  };
  const finishRound = () => {
    const ms = Date.now() - startedAt;
    const next = [...rounds, ms];
    setRounds(next);
    setPhase(mode === "repeated" && next.length < MAX_ROUNDS ? "between" : "questions");
    topRef.current?.scrollIntoView();
  };
  const numbers = material.questions.flatMap((g) => g.items.map((i) => i.number));
  const unanswered = numbers.filter((n) => !isAnswered(responses[n])).length;

  const submit = () =>
    startTransition(async () => {
      setError(null);
      try {
        setResult(await submitReadingAction({ slug: material.slug, seed: material.seed, kind: mode, roundsMs: rounds, responses }));
        setPhase("done");
      } catch {
        setError("Could not save. Try again.");
      }
    });

  const reset = () =>
    startTransition(async () => {
      setMaterial(await newReadingAction());
      setRounds([]);
      setResponses({});
      setResult(null);
      setPhase("ready");
    });

  const lastWpm = rounds.length ? wpmOf(material.words, rounds[rounds.length - 1]) : null;

  return (
    <div ref={topRef} className="space-y-4" data-testid="reading-trainer" data-slug={material.slug}>
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5 text-sm">
        <span className="font-semibold text-ink">{material.title}</span>
        <span className="text-sm font-medium text-accent-strong">Band {material.band.toFixed(1)}</span>
        <span className="text-muted">{material.words} words</span>
        {phase === "reading" && (
          <span className="ml-auto font-mono tabular-nums text-ink" aria-label="Reading time">
            ⏱ {formatDuration(now - startedAt)}
          </span>
        )}
      </div>

      {phase === "ready" && (
        <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8" data-testid="reading-ready">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Mode" onKeyDown={radioKeys}>
            {(["wpm", "repeated"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={`rounded-lg border px-3 py-1.5 text-sm ${mode === m ? "border-accent bg-accent-soft text-accent-strong" : "border-line text-ink"}`}
              >
                {m === "wpm" ? "Timed reading" : "Repeated reading"}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-ink">
            {mode === "wpm"
              ? "Read the passage once at your normal exam pace, then press Done. The text is hidden and you answer a few questions from memory."
              : `Read the same passage up to ${MAX_ROUNDS} times, trying to read faster each time without losing the meaning. Repeated reading builds fluency.`}
          </p>
          <p className="mt-1 text-xs text-muted">
            Your speed counts only if you get at least {Math.round(COMPREHENSION_THRESHOLD * 100)}% of the questions right. Exam pace is about {TARGET_WPM} WPM.
          </p>
          <button type="button" onClick={startRound} className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong">
            Start reading
          </button>
        </section>
      )}

      {phase === "reading" && (
        <article className="rounded-2xl border border-line bg-surface p-6 sm:p-8" data-testid="reading-text">
          <div className="prose-reading space-y-4 font-reading text-[17px] leading-relaxed text-ink">
            {material.paragraphs.map((p) => (
              <p key={p.label}>
                <span className="mr-2 font-sans text-sm font-semibold text-accent">{p.label}</span>
                {p.text}
              </p>
            ))}
          </div>
          <button type="button" onClick={finishRound} className="mt-6 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong">
            Done reading
          </button>
        </article>
      )}

      {phase === "between" && lastWpm !== null && (
        <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8" data-testid="reading-between">
          <p className="text-sm text-muted">Read {rounds.length}</p>
          <p className="font-reading text-3xl font-semibold text-ink">{lastWpm} WPM</p>
          <p className="mt-2 text-sm text-ink">Read it again and try to be faster while still following the ideas.</p>
          <div className="mt-4 flex gap-3">
            <button type="button" onClick={startRound} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong">
              Read again ({rounds.length + 1}/{MAX_ROUNDS})
            </button>
            <button type="button" onClick={() => setPhase("questions")} className="rounded-lg border border-line px-4 py-2 text-sm text-ink hover:border-accent">
              Go to the questions
            </button>
          </div>
        </section>
      )}

      {(phase === "questions" || phase === "done") && (
        <section className="space-y-4" data-testid="reading-questions" data-slug={material.slug}>
          {phase === "questions" && (
            <p className="rounded-lg bg-surface-2 px-4 py-3 text-sm text-ink">The text is hidden now. Answer from what you remember.</p>
          )}
          {material.questions.map((g) => (
            <QuestionGroupPractice
              key={g.items[0].number}
              group={g}
              paragraphLabels={material.paragraphs.map((p) => p.label)}
              responses={responses}
              confidence={{}}
              results={null}
              activeEvidence={null}
              onAnswer={(n, v) => setResponses((r) => ({ ...r, [n]: v }))}
              onToggleEvidence={() => {}}
            />
          ))}
          {phase === "questions" && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={submit}
                disabled={pending || unanswered > 0}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
              >
                {pending ? "Checking…" : "Check comprehension"}
              </button>
              {unanswered > 0 && <span className="text-sm text-muted">{unanswered} unanswered</span>}
              {error && <span className="text-sm text-danger">{error}</span>}
            </div>
          )}
        </section>
      )}

      {phase === "done" && result && (
        <section className="rounded-xl border border-accent/40 bg-surface p-6" data-testid="reading-result">
          <div className="flex flex-wrap items-end gap-x-10 gap-y-3">
            {result.rounds.map((r) => (
              <div key={r.round}>
                <p className="text-sm font-medium text-muted">{result.rounds.length > 1 ? `Read ${r.round}` : "Speed"}</p>
                <p className="font-reading text-4xl font-semibold text-ink" data-testid={`wpm-${r.round}`}>
                  {r.wpm} <span className="text-base font-normal text-muted">WPM</span>
                </p>
              </div>
            ))}
            <div>
              <p className="text-sm font-medium text-muted">Comprehension</p>
              <p className="font-reading text-4xl font-semibold text-ink" data-testid="comprehension">
                {result.correct}/{result.total}
              </p>
            </div>
          </div>
          <p className={`mt-3 text-sm font-medium ${result.counted ? "text-success" : "text-danger"}`} data-testid="reading-counted">
            {result.counted
              ? `Counted. ${speedLabel(result.rounds[0].wpm)}`
              : result.tooFast
                ? `Not counted: over ${MAX_READING_WPM} WPM is skimming, not reading. Read the whole text at your exam pace.`
                : "Not counted: too few answers were right, so the reading was probably too fast to follow. Slow down a little."}
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            {result.feedback.map((f) => (
              <li key={f.number} className={f.correct ? "text-success" : "text-danger"}>
                {f.correct ? "✓" : "✗"} Question {f.number}
                {!f.correct && <span className="text-muted"> · correct: {f.correctAnswer}</span>}
              </li>
            ))}
          </ul>
          <button type="button" onClick={reset} disabled={pending} className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60">
            {pending ? "Loading…" : "New passage"}
          </button>
        </section>
      )}
    </div>
  );
}
