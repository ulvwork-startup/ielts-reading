"use client";

import { radioKeys } from "@/lib/ui/radio-keys";
import { useEffect, useState, useTransition } from "react";
import { newVocabTestAction, submitVocabTestAction } from "@/app/practice/vocabulary/actions";
import { TARGET_SECONDS, type PublicPart, type PublicQuestion, type PublicTest, type QuestionResult, type TestResult } from "@/lib/useofenglish/test";

const LETTERS = ["A", "B", "C", "D"];

/**
 * Vocabulary section test (feature 37): word formation, gap fill from a box, phrasal verbs, collocations.
 * Answers stay in the browser until "Check answers"; the server rebuilds the test from its seed and grades it.
 */
export function VocabTest({ initial }: { initial: PublicTest }) {
  const [test, setTest] = useState(initial);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<TestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const [seconds, setSeconds] = useState(0);
  const [usedSeconds, setUsedSeconds] = useState<number | null>(null);

  // Exam clock: counts up from when the test is shown, stops at submit. It never blocks submitting.
  useEffect(() => {
    if (result) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [result, test.seed]);

  const set = (id: string, v: string) => {
    setConfirming(false);
    setAnswers((a) => ({ ...a, [id]: v }));
  };
  const answered = Object.values(answers).filter((v) => v.trim() !== "").length;
  const byId = new Map(result?.questions.map((q) => [q.id, q]) ?? []);

  const unanswered = test.size - answered;
  const submit = () => {
    if (unanswered > 0 && !confirming) return setConfirming(true);
    startTransition(async () => {
      setError(null);
      setConfirming(false);
      try {
        setResult(await submitVocabTestAction({ seed: test.seed, answers }));
        setUsedSeconds(seconds);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
        setError("Could not check your answers. Try again.");
      }
    });
  };

  const again = () =>
    startTransition(async () => {
      setError(null);
      try {
        setTest(await newVocabTestAction());
        setAnswers({});
        setResult(null);
        setSeconds(0);
        setUsedSeconds(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
        setError("Could not load a new test. Try again.");
      }
    });

  return (
    <div data-testid="vocab-test" data-seed={test.seed}>
      {result && <Summary result={result} onAgain={again} pending={pending} seconds={usedSeconds ?? seconds} />}

      <div className="space-y-12">
        {test.parts.map((part, i) => (
          <Part key={part.kind} part={part} index={i} answers={answers} set={set} results={result ? byId : null} />
        ))}
      </div>

      {!result && (
        // Stays in reach (above the phone tab bar), so the exam clock is visible while you answer.
        <div className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 mt-10 flex items-center gap-4 bg-bg py-3 md:bottom-0 md:py-4">
          <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-surface-2">
            <span
              className="block h-full origin-left bg-ink transition-transform duration-300 ease-(--ease-out) motion-reduce:transition-none"
              style={{ transform: `scaleX(${answered / test.size})` }}
            />
          </span>
          <span className="whitespace-nowrap text-sm tabular-nums text-muted" data-testid="vocab-answered">
            {answered} / {test.size}
            <span className="sr-only sm:not-sr-only"> answered</span>
          </span>
          <span
            className={`whitespace-nowrap text-sm font-medium tabular-nums ${seconds > TARGET_SECONDS ? "text-danger" : "text-ink"}`}
            data-testid="vocab-clock"
            aria-label={`Time used ${clock(seconds)} of ${clock(TARGET_SECONDS)}`}
          >
            {clock(seconds)} / {clock(TARGET_SECONDS)}
          </span>
          <button
            type="button"
            onClick={submit}
            disabled={pending}
            className="ml-auto inline-flex h-12 shrink-0 items-center whitespace-nowrap rounded-full bg-ink px-6 font-semibold text-highlight hover:bg-black disabled:opacity-60"
          >
            {pending ? "Checking…" : confirming ? `Submit with ${unanswered} unanswered` : "Check answers"}
          </button>
        </div>
      )}
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
    </div>
  );
}

function clock(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function Summary({ result, onAgain, pending, seconds }: { result: TestResult; onAgain: () => void; pending: boolean; seconds: number }) {
  return (
    <section className="mb-12 border-y-2 border-ink py-6" data-testid="vocab-result" aria-live="polite">
      <p className="text-base font-medium text-ink">Your score</p>
      <p className="display mt-1 text-6xl text-ink" data-testid="vocab-score">
        <span className="marker-full draw">
          {result.score} / {result.size}
        </span>
      </p>
      <ul className="mt-5 grid gap-2 sm:grid-cols-4">
        {result.parts.map((p) => (
          <li key={p.kind} className="flex items-baseline justify-between gap-3 border-b border-line pb-2 sm:block">
            <span className="text-sm text-muted">{p.title}</span>
            <span className="block text-lg font-semibold tabular-nums text-ink">
              {p.score} / {p.size}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">
        Time used: <span className="font-medium tabular-nums text-ink">{clock(seconds)}</span>
        {seconds > TARGET_SECONDS ? " (over the 15 minutes of the exam)" : " (within the 15 minutes of the exam)"}. Read the explanation under
        each question, then try a new test.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onAgain}
          disabled={pending}
          className="inline-flex h-12 items-center rounded-full bg-ink px-6 font-semibold text-highlight hover:bg-black disabled:opacity-60"
        >
          {pending ? "Loading…" : "New test"}
        </button>
      </div>
    </section>
  );
}

type PartProps = {
  part: PublicPart;
  index: number;
  answers: Record<string, string>;
  set: (id: string, v: string) => void;
  results: Map<string, QuestionResult> | null;
};

function Part({ part, index, answers, set, results }: PartProps) {
  const used = new Set(part.kind === "word-box" ? part.questions.map((q) => answers[q.id]).filter(Boolean) : []);
  return (
    <section aria-labelledby={`part-${index}`} data-part={part.kind}>
      <h2 id={`part-${index}`} className="text-2xl font-semibold tracking-tight text-ink">
        Part {index + 1}: {part.title}
      </h2>
      <p className="mt-1 text-muted">{part.instructions}</p>

      {part.words && (
        <ul className="mt-4 flex flex-wrap gap-2 border-2 border-ink p-3" aria-label="Words in the box">
          {part.words.map((w) => (
            <li key={w} className={`rounded px-2 py-1 font-reading text-[17px] ${used.has(w) ? "text-muted line-through" : "text-ink"}`}>
              {w}
            </li>
          ))}
        </ul>
      )}

      <ol className="mt-4 border-t-2 border-ink">
        {part.questions.map((q) => (
          <li key={q.id} className="border-b border-line py-5" data-question={q.n}>
            <Question part={part} q={q} value={answers[q.id] ?? ""} set={(v) => set(q.id, v)} result={results?.get(q.id) ?? null} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function Question({ part, q, value, set, result }: { part: PublicPart; q: PublicQuestion; value: string; set: (v: string) => void; result: QuestionResult | null }) {
  const label = `Question ${q.n}`;
  const locked = result !== null;
  const tone = !result ? "border-ink" : result.correct ? "border-success bg-success/10" : "border-danger bg-danger/10";

  let gap: React.ReactNode;
  if (part.kind === "word-formation") {
    gap = (
      <input
        aria-label={label}
        value={value}
        onChange={(e) => set(e.target.value)}
        disabled={locked}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className={`mx-1 inline-block w-40 border-b-2 bg-transparent px-1 font-sans text-[17px] text-ink outline-none focus:border-accent ${tone}`}
      />
    );
  } else if (part.kind === "word-box") {
    gap = (
      <select
        aria-label={label}
        value={value}
        onChange={(e) => set(e.target.value)}
        disabled={locked}
        className={`mx-1 inline-block rounded border-2 bg-paper px-1 py-0.5 font-sans text-[16px] text-ink ${tone}`}
      >
        <option value="">choose…</option>
        {part.words?.map((w) => (
          <option key={w} value={w}>
            {w}
          </option>
        ))}
      </select>
    );
  } else {
    const picked = value === "" ? null : Number(value);
    gap = (
      <span className={`mx-1 inline-block min-w-20 border-b-2 px-1 text-center font-sans ${tone}`}>
        {picked !== null && q.options ? (
          <span key={picked} className={result ? undefined : "gap-fill px-1"}>
            {q.options[picked]}
          </span>
        ) : (
          "\u00a0"
        )}
      </span>
    );
  }

  return (
    <div>
      <p className="font-reading text-lg leading-loose text-ink">
        <span className="mr-2 font-sans text-sm font-semibold tabular-nums text-muted">{q.n}</span>
        {q.before}
        {gap}
        {q.after}
        {q.root && <span className="ml-3 font-sans text-sm font-semibold tracking-wider text-ink">{q.root}</span>}
      </p>

      {q.options && (
        <div role="radiogroup" aria-label={label} onKeyDown={radioKeys} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {q.options.map((o, i) => {
            const isPicked = value === String(i);
            const isRight = result && result.answer === o;
            const state = !result ? (isPicked ? "picked" : "idle") : isRight ? "right" : isPicked ? "wrong" : "idle";
            return (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={isPicked}
                disabled={locked}
                onClick={() => set(String(i))}
                className={`rounded-lg border px-3 py-2 text-left text-[15px] transition ${
                  state === "right"
                    ? "border-success bg-success/10 text-ink"
                    : state === "wrong"
                      ? "border-danger bg-danger/10 text-ink"
                      : state === "picked"
                        ? "border-ink bg-highlight text-ink"
                        : "border-line text-ink hover:border-ink"
                }`}
              >
                <span className="mr-2 font-semibold text-muted">{LETTERS[i]}</span>
                {o}
              </button>
            );
          })}
        </div>
      )}

      {result && (
        <div className="mt-3 text-sm" data-testid="vocab-feedback">
          <p className={result.correct ? "font-medium text-success" : "font-medium text-danger"}>
            {result.correct ? "Correct." : result.given ? `Not quite: the answer is “${result.answer}”.` : `No answer: it is “${result.answer}”.`}
          </p>
          <p className="mt-1 text-muted">{result.explanation}</p>
        </div>
      )}
    </div>
  );
}
