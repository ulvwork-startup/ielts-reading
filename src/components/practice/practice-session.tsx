"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { submitAttemptAction } from "@/app/passages/[slug]/actions";
import type { AttemptResult, GradedItem } from "@/db/practice";
import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";
import { clearDraft, loadDraft, saveDraft } from "@/lib/practice/draft";
import { isAnswered } from "@/lib/practice/grading";
import type { PublicPassage } from "@/lib/practice/public";
import { formatDuration, summarize } from "@/lib/practice/summary";
import { PASSAGE_TARGET_MS, timeReport } from "@/lib/practice/timing";
import { TimeCoach } from "./time-coach";
import { CONFIDENCE_LABELS, type Confidence, type ItemResponse } from "@/lib/practice/types";
import { FileViewer } from "@/components/upload/file-viewer";
import { PassageReader } from "./passage-reader";
import { QuestionGroupPractice } from "./question-inputs";

/** Longest gap between two interactions that still counts as time spent on a question. */
const MAX_INTERACTION_GAP_MS = 5 * 60 * 1000;

/** Used by the coach (transfer passage, weekly checkpoint): its own submit, a server-side start time and a time limit. */
export type CoachedPassage = {
  submit: (payload: { responses: Record<number, ItemResponse>; confidence: Record<number, Confidence>; timeMs: Record<number, number> }) => Promise<AttemptResult>;
  /** When the stage started (server clock), so a reload keeps the same timer. */
  startedAt: number;
  /** Submit automatically when this much time has passed. */
  timeLimitMs?: number;
  /** The teacher ended it early: whatever is answered is submitted now. */
  ended?: boolean;
  /** Unsent answers are kept in this browser under this name (see lib/practice/draft.ts). */
  draftKey: string;
  /** "after": the tutor appears only once the passage is submitted (the passage is a test of transfer). */
  tutor: "always" | "after";
  label: string;
  continueLabel: string;
  onContinue: () => void;
  /** Called whenever the number of answered questions changes (class readings report it to the teacher). */
  onAnsweredChange?: (answered: number) => void;
  /** Called once the answers are graded. */
  onSubmitted?: () => void;
};

export function PracticeSession({ passage, coach }: { passage: PublicPassage; coach?: CoachedPassage }) {
  const [responses, setResponses] = useState<Record<number, ItemResponse>>({});
  const [confidence, setConfidence] = useState<Record<number, Confidence>>({});
  const [result, setResult] = useState<AttemptResult | null>(null);
  /** Per-question time at submission, for the time coach. */
  const [timeSnapshot, setTimeSnapshot] = useState<Record<number, number>>({});
  const [activeEvidence, setActiveEvidence] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<React.ReactNode>(null);
  const [restored, setRestored] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [pending, startTransition] = useTransition();

  const startedAt = useRef<number | null>(null);
  const lastInteraction = useRef<number | null>(null);
  const timeMs = useRef<Record<number, number>>({});

  const resultsRef = useRef<HTMLDivElement>(null);
  const draftKey = coach?.draftKey ?? `passage-${passage.slug}`;
  const draftReady = useRef(false);

  // Timer starts once the page is on screen (or when the coach stage began). Unsent answers from before a
  // reload come back first; self-timed practice then continues from the time already spent.
  const coachStart = coach?.startedAt;
  useEffect(() => {
    const draft = draftReady.current ? null : loadDraft(draftKey);
    draftReady.current = true;
    if (draft && Object.keys(draft.responses).length > 0) {
      timeMs.current = draft.timeMs;
      setResponses(draft.responses);
      setConfidence(draft.confidence);
      setRestored(true);
    }
    startedAt.current ??= coachStart ?? Date.now() - (draft?.elapsed ?? 0);
    lastInteraction.current = Date.now();
    if (result) return;
    const tick = () => {
      if (startedAt.current) setElapsed(Date.now() - startedAt.current);
    };
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [coachStart, draftKey, result]);

  useEffect(() => {
    if (!draftReady.current || result || Object.keys(responses).length === 0) return;
    saveDraft(draftKey, { responses, confidence, timeMs: timeMs.current, elapsed: Date.now() - (startedAt.current ?? Date.now()), savedAt: Date.now() });
  }, [draftKey, responses, confidence, result]);

  // The score is what the learner wants to see: on phones it sits below the passage, so go there.
  useEffect(() => {
    const el = resultsRef.current;
    if (!result || !el) return;
    const wide = window.matchMedia("(min-width: 1024px)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: wide ? 0 : el.getBoundingClientRect().top + window.scrollY - 180, behavior: reduce ? "auto" : "smooth" });
  }, [result]);

  const items = useMemo(
    () =>
      passage.questionGroups.flatMap((g) =>
        g.items.map((i) => ({ number: i.number, marks: g.type === "multiple_choice" ? g.selectCount : 1 })),
      ),
    [passage],
  );
  const totalMarks = items.reduce((n, i) => n + i.marks, 0);
  const answeredCount = items.filter((i) => isAnswered(responses[i.number])).length;
  const unanswered = items.length - answeredCount;
  const onAnsweredChange = coach?.onAnsweredChange;
  useEffect(() => {
    onAnsweredChange?.(answeredCount);
  }, [answeredCount, onAnsweredChange]);

  /** Time between interactions is credited to the question being answered (feature 16 data). */
  const track = useCallback((n: number) => {
    const now = Date.now();
    const gap = now - (lastInteraction.current ?? now);
    timeMs.current[n] = (timeMs.current[n] ?? 0) + Math.min(gap, MAX_INTERACTION_GAP_MS);
    lastInteraction.current = now;
  }, []);

  const onAnswer = useCallback(
    (n: number, value: ItemResponse) => {
      track(n);
      setResponses((r) => ({ ...r, [n]: value }));
      setConfirming(false);
    },
    [track],
  );

  const onConfidence = useCallback((n: number, value: Confidence) => {
    setConfidence((c) => ({ ...c, [n]: value }));
  }, []);

  const submit = (force = false) => {
    if (unanswered > 0 && !confirming && !force) {
      setConfirming(true);
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const res = coach
          ? await coach.submit({ responses, confidence, timeMs: timeMs.current })
          : await submitAttemptAction({
              slug: passage.slug,
              responses,
              confidence,
              timeMs: timeMs.current,
              startedAt: startedAt.current ?? Date.now(),
            });
        if ("locked" in res) {
          setConfirming(false);
          setError(
            <>
              This passage is part of your class reading. Answer it in{" "}
              <Link href="/classes" className="font-medium underline">
                My classes
              </Link>
              .
            </>,
          );
          return;
        }
        clearDraft(draftKey);
        setRestored(false);
        setTimeSnapshot({ ...timeMs.current });
        setResult(res);
        coach?.onSubmitted?.();
        setConfirming(false);
      } catch {
        setError("Could not submit your answers. Check your connection and try again.");
      }
    });
  };

  // Timed coach passages submit themselves when the time is up (answers so far are kept).
  const limit = coach?.timeLimitMs;
  const timeUp = (limit !== undefined && elapsed >= limit) || coach?.ended === true;
  const autoSubmitted = useRef(false);
  useEffect(() => {
    if (timeUp && !result && !pending && !autoSubmitted.current) {
      autoSubmitted.current = true;
      submit(true);
    }
  });

  const reset = () => {
    clearDraft(draftKey);
    setRestored(false);
    setResponses({});
    setConfidence({});
    setResult(null);
    setActiveEvidence(null);
    timeMs.current = {};
    startedAt.current = Date.now();
    lastInteraction.current = startedAt.current;
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resultsByNumber = useMemo(
    () => (result ? new Map(result.items.map((i) => [i.number, i])) : null),
    [result],
  );
  const correctCount = result?.items.filter((i) => i.correct).length ?? 0;
  const evidenceFor = activeEvidence !== null ? resultsByNumber?.get(activeEvidence) : undefined;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      {/* Session bar */}
      <div className="sticky top-16 z-30 -mx-4 mb-6 border-b border-line bg-bg px-4 py-3 sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {coach ? (
            <span className="text-sm font-medium text-accent-strong">{coach.label}</span>
          ) : (
            <Link href="/passages" className="text-sm text-muted hover:text-accent">
              ← Passages
            </Link>
          )}
          <span className="flex items-center gap-1.5 text-sm font-medium tabular-nums text-ink" aria-label="Time elapsed">
            <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" className="text-muted"><circle cx="8" cy="8.5" r="5.75" stroke="currentColor" strokeWidth="1.5" /><path d="M8 5.5v3l2 1.25M6.5 1.75h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            {formatDuration(result ? result.durationMs : elapsed)}
            <span className={!result && elapsed > (limit ?? PASSAGE_TARGET_MS) ? "text-danger" : "text-muted"}> / {formatDuration(limit ?? PASSAGE_TARGET_MS)}</span>
          </span>
          <span className="text-sm text-muted">
            {result ? `${correctCount}/${items.length} correct` : `${answeredCount}/${items.length} answered`}
          </span>
          <div className="ml-auto flex items-center gap-2">
            {result && coach ? (
              <button
                type="button"
                onClick={coach.onContinue}
                className="inline-flex h-10 items-center rounded-xl bg-accent px-4 text-sm font-medium text-surface hover:bg-accent-strong"
              >
                {coach.continueLabel}
              </button>
            ) : result ? (
              <button
                type="button"
                onClick={reset}
                className="inline-flex h-10 items-center rounded-xl border border-line bg-surface px-4 text-sm font-medium text-ink hover:border-accent"
              >
                Try again
              </button>
            ) : (
              <button
                type="button"
                onClick={() => submit()}
                disabled={pending}
                className="inline-flex h-10 items-center whitespace-nowrap rounded-xl bg-accent px-4 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
              >
                {pending ? "Checking…" : confirming ? `Submit with ${unanswered} unanswered` : "Check answers"}
              </button>
            )}
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        )}
        {restored && !result && (
          <p role="status" className="mt-2 text-sm text-muted" data-testid="draft-restored">
            Your unsent answers are back.{" "}
            {!coach && (
              <button type="button" onClick={reset} className="font-medium text-ink underline">
                Start over
              </button>
            )}
          </p>
        )}
        <div aria-hidden className="absolute inset-x-0 -bottom-px h-0.5 origin-left bg-accent transition-transform duration-300 ease-out" style={{ transform: `scaleX(${items.length ? answeredCount / items.length : 0})` }} />
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {passage.fileType ? (
          // A file passage (feature 35): the teacher's PDF or photo instead of text; it holds the questions too.
          <section aria-label="Passage file" className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
            <h1 className="mb-3 text-2xl font-semibold tracking-tight text-ink">{passage.title}</h1>
            <FileViewer src={`/api/passage-file/${passage.slug}`} type={passage.fileType} title={passage.title} />
          </section>
        ) : (
        <PassageReader
          slug={passage.slug}
          title={passage.title}
          paragraphs={passage.paragraphs}
          activeEvidence={evidenceFor ? { number: evidenceFor.number, evidence: evidenceFor.evidence } : null}
          meta={
            <>
              <span className="font-medium text-accent-strong">
                {passage.difficulty === null ? "Own material" : `Band ${passage.difficulty.toFixed(1)}`}
              </span>
              <span className="text-muted">
                {passage.topic} · {passage.wordCount} words
              </span>
            </>
          }
        />
        )}

        <div className="space-y-5">
          {passage.questionsOrigin && (
            <p data-testid="questions-origin" className="border-l-4 border-warn px-3 py-1 text-sm text-ink">
              {passage.questionsOrigin === "file" ? (
                <>
                  <strong>Answer sheet.</strong> Read the text and the questions on the file, then give each answer here.
                  The answer key is your teacher&apos;s; the app did not check it.
                </>
              ) : passage.questionsOrigin === "generated" ? (
                <>
                  <strong>Not verified.</strong> These questions were written by AI for your own text and were not checked
                  by a second model or a person. An answer key can be wrong: if feedback looks wrong, trust the text.
                </>
              ) : (
                <>
                  <strong>Your own questions.</strong> The questions and answer key are the ones you entered; the app did
                  not check them.
                </>
              )}{" "}
              Results here do not change your level or skill map.
            </p>
          )}
          {result && (
            <div ref={resultsRef}>
              <ResultsSummary result={result} totalMarks={totalMarks} timeMs={timeSnapshot} />
            </div>
          )}
          {!result && !passage.fileType && (
            <p className="px-1 text-sm text-muted">
              Answer the questions, then press <strong className="text-ink">Check answers</strong>. Tip: select words in
              the passage to highlight them or add a note. Rating how sure you are helps you spot overconfidence.
            </p>
          )}
          {passage.questionGroups.map((g) => (
            <QuestionGroupPractice
              key={g.items[0].number}
              group={g}
              // No tutor on a file passage: the app has no text to explain from.
              tutorSlug={passage.fileType ? undefined : passage.slug}
              tutorFor={coach?.tutor === "after" ? () => result !== null : undefined}
              paragraphLabels={passage.paragraphs.map((p) => p.label)}
              responses={responses}
              confidence={confidence}
              results={resultsByNumber}
              activeEvidence={activeEvidence}
              onAnswer={onAnswer}
              onConfidence={onConfidence}
              onToggleEvidence={(n) => setActiveEvidence((cur) => (cur === n ? null : n))}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function ResultsSummary({ result, totalMarks, timeMs }: { result: AttemptResult; totalMarks: number; timeMs: Record<number, number> }) {
  const report = timeReport(
    result.items.map((i) => ({ number: i.number, type: i.type, marks: i.maxMarks, correct: i.correct, timeMs: timeMs[i.number] ?? null })),
    result.durationMs,
  );
  const s = summarize(result.items);
  const pct = Math.round((result.score / Math.max(1, totalMarks)) * 100);
  const wrong = result.items.filter((i: GradedItem) => !i.correct).length;
  const rated = s.byConfidence.filter((c) => c.total > 0);

  return (
    <section className="rise rounded-2xl border border-line bg-surface p-6" aria-label="Results" data-testid="results">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Your score</p>
          <p className="display mt-1 text-6xl tabular-nums text-ink" data-testid="score">
            <span className="marker-full draw">
              {result.score}/{result.maxScore}
            </span>
          </p>
        </div>
        <div className="text-right text-sm text-muted">
          <p>{pct}% correct</p>
          <p>Time: {formatDuration(result.durationMs)}</p>
        </div>
      </div>

      {result.levelChange && (
        <p className="mt-3 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent-strong" data-testid="level-up">
          Level up! You mastered Band {result.levelChange.from.toFixed(1)}
          {result.levelChange.to >= 9 ? " and completed the path to Band 9." : ` and unlocked Band ${result.levelChange.to.toFixed(1)}.`}{" "}
          <Link href="/path" className="font-medium underline">
            See my path
          </Link>
        </p>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <h3 className="text-sm font-medium text-muted">By question type</h3>
          <ul className="mt-2 space-y-1.5 text-sm">
            {s.byType.map((t) => (
              <li key={t.type}>
                <div className="flex justify-between">
                  <span>{QUESTION_TYPE_LABELS[t.type]}</span>
                  <span className="tabular-nums text-muted">
                    {t.marks}/{t.max}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <div
                    className={`fill-in h-1.5 rounded-full ${t.marks === t.max ? "bg-success" : "bg-accent"}`}
                    style={{ width: `${(t.marks / Math.max(1, t.max)) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-medium text-muted">How sure were you?</h3>
          {rated.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Rate your confidence next time to see how well you judge your answers.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {rated.map((c) => (
                <li key={c.confidence} className="flex justify-between">
                  <span>{CONFIDENCE_LABELS[c.confidence]}</span>
                  <span className="tabular-nums text-muted">
                    {c.correct}/{c.total} correct
                  </span>
                </li>
              ))}
            </ul>
          )}
          {s.sureButWrong > 0 && (
            <p className="mt-2 text-sm text-danger">
              You were sure about {s.sureButWrong} wrong answer{s.sureButWrong > 1 ? "s" : ""}. These are the most
              important ones to review.
            </p>
          )}
        </div>
      </div>

      {wrong > 0 && (
        <p className="mt-4 text-sm text-muted">
          For each wrong answer, open the evidence, then tell us why you missed it. Your reflections are saved in{" "}
          <Link href="/mistakes" className="text-accent hover:underline">
            My mistakes
          </Link>
          .
        </p>
      )}
      <div className="mt-4">
        <TimeCoach report={report} />
      </div>
    </section>
  );
}
