"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { startPlacementAction, submitPlacementStepAction, type PlacementStart } from "@/app/placement/actions";
import { PassageReader } from "@/components/practice/passage-reader";
import { QuestionGroupPractice } from "@/components/practice/question-inputs";
import type { GroupMaterial } from "@/db/lessons";
import type { PlacementResult } from "@/db/placement";
import { PLACEMENT_RULES } from "@/lib/placement/cat";
import { isAnswered } from "@/lib/practice/grading";
import type { Confidence, ItemResponse } from "@/lib/practice/types";
import { PlacementResultView } from "./placement-result";

type Running = { testId: number; startedAt: number; step: number; material: GroupMaterial };

/**
 * The adaptive placement test (feature 1): one question set at a time, no feedback until the end.
 * The server picks every next set from the answers so far.
 */
export function PlacementFlow({ resume, last }: { resume: PlacementStart | null; last: PlacementResult | null }) {
  const [running, setRunning] = useState<Running | null>(resume);
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const start = () => {
    setError(null);
    startTransition(async () => {
      try {
        setRunning(await startPlacementAction());
      } catch {
        setError("Could not start the test. Try again.");
      }
    });
  };

  if (result) return <PlacementResultView result={result} justFinished />;
  if (running)
    return (
      <PlacementStep
        key={`${running.testId}-${running.step}`}
        running={running}
        onNext={(outcome) => {
          window.scrollTo({ top: 0 });
          if (outcome.done) {
            setRunning(null);
            setResult(outcome.result);
          } else setRunning({ ...running, step: outcome.step, material: outcome.material });
        }}
      />
    );

  return (
    <div className="space-y-6">
      {last && <PlacementResultView result={last} />}
      <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8" data-testid="placement-intro">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">{last ? "Take the test again" : "How the test works"}</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink">
          <li>
            About 15 minutes: {PLACEMENT_RULES.minSteps}–{PLACEMENT_RULES.maxSteps} short question sets, each on a different passage.
          </li>
          <li>The test adapts: after each set, the next one is harder or easier depending on your answers.</li>
          <li>You will not see whether you were right until the end. Do your best and leave nothing blank: a guess is fine.</li>
          <li>At the end you get an estimated band, its CEFR level, and the level where your path starts.</li>
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={start}
            disabled={pending}
            className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
          >
            {pending ? "Preparing…" : last ? "Retake the placement test" : "Start the placement test"}
          </button>
          {error && <span className="text-sm text-danger">{error}</span>}
        </div>
      </section>
    </div>
  );
}

function PlacementStep({ running, onNext }: { running: Running; onNext: (o: Awaited<ReturnType<typeof submitPlacementStepAction>>) => void }) {
  const { passage, group, ref } = running.material;
  const numbers = useMemo(() => group.items.map((i) => i.number), [group]);
  const [responses, setResponses] = useState<Record<number, ItemResponse>>({});
  const [confidence, setConfidence] = useState<Record<number, Confidence>>({});
  const [confirmBlank, setConfirmBlank] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const answeredAt = useRef<Record<number, number>>({});
  const shownAt = useRef(0);
  const elapsed = useElapsed(running.startedAt);

  useEffect(() => {
    shownAt.current = Date.now();
  }, []);

  const unanswered = numbers.filter((n) => !isAnswered(responses[n])).length;

  const submit = () => {
    setError(null);
    if (unanswered > 0 && !confirmBlank) {
      setConfirmBlank(true);
      return;
    }
    startTransition(async () => {
      try {
        const timeMs = Object.fromEntries(Object.entries(answeredAt.current).map(([n, t]) => [n, Math.max(0, t - shownAt.current)]));
        onNext(
          await submitPlacementStepAction({
            testId: running.testId,
            slug: passage.slug,
            groupIndex: ref.groupIndex,
            responses,
            confidence,
            timeMs,
          }),
        );
      } catch {
        setError("Could not save your answers. Try again.");
      }
    });
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3" data-testid="placement-progress">
        <span className="text-sm font-medium text-ink">
          Set {running.step} <span className="text-muted">of up to {PLACEMENT_RULES.maxSteps}</span>
        </span>
        <div className="flex gap-1" aria-hidden>
          {Array.from({ length: PLACEMENT_RULES.maxSteps }, (_, i) => (
            <span
              key={i}
              className={`h-1.5 w-8 rounded ${i < running.step - 1 ? "bg-success" : i === running.step - 1 ? "bg-accent" : "bg-surface-2"}`}
            />
          ))}
        </div>
        <span className="ml-auto font-mono text-sm tabular-nums text-muted" aria-label="Time used">
          {formatClock(elapsed)} / 15:00
        </span>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <PassageReader
          slug={passage.slug}
          title={passage.title}
          paragraphs={passage.paragraphs}
          activeEvidence={null}
          wordLookup={false}
          meta={<span className="text-muted">{passage.topic}</span>}
        />
        <div className="space-y-4" data-slug={passage.slug}>
          <QuestionGroupPractice
            group={group}
            paragraphLabels={passage.paragraphs.map((p) => p.label)}
            responses={responses}
            confidence={confidence}
            results={null}
            activeEvidence={null}
            onAnswer={(n, v) => {
              answeredAt.current[n] = Date.now();
              setConfirmBlank(false);
              setResponses((r) => ({ ...r, [n]: v }));
            }}
            onConfidence={(n, v) => setConfidence((c) => ({ ...c, [n]: v }))}
            onToggleEvidence={() => {}}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={submit}
              disabled={pending}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
            >
              {pending ? "Saving…" : confirmBlank ? `Continue with ${unanswered} blank` : "Save and continue"}
            </button>
            {unanswered > 0 && !confirmBlank && <span className="text-sm text-muted">{unanswered} unanswered</span>}
            {confirmBlank && <span className="text-sm text-muted">Blank answers count as wrong. A guess is better.</span>}
            {error && <span className="text-sm text-danger">{error}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

function useElapsed(since: number) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [since]);
  return Math.max(0, now - since);
}

const formatClock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
