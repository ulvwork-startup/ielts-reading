"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { submitGroupAction, type CheckedItem } from "@/app/lessons/actions";
import { PassageReader } from "@/components/practice/passage-reader";
import { QuestionGroupPractice } from "@/components/practice/question-inputs";
import type { GroupMaterial } from "@/db/lessons";
import type { QuestionType } from "@/lib/content/schema";
import type { LessonProgress } from "@/lib/lessons/progress";
import { isJudgementType, missingJustifications } from "@/lib/lessons/not-given";
import { isAnswered } from "@/lib/practice/grading";
import type { Confidence, ItemResponse } from "@/lib/practice/types";
import { JudgementNote, NotGivenJustification } from "./justification";

export type RoundResult = { score: number; maxScore: number; progress: LessonProgress | null; type: QuestionType };

/**
 * One passage with ONE question group, answered without hints and submitted together.
 * Used for independent lesson practice and for each round of mixed practice.
 */
export function GroupRound({
  material,
  mode,
  lessonType,
  submitLabel = "Check answers",
  onDone,
  children,
}: {
  material: GroupMaterial;
  mode: "lesson" | "mixed";
  lessonType?: QuestionType;
  submitLabel?: string;
  onDone?: (r: RoundResult) => void;
  children?: React.ReactNode;
}) {
  const { passage, group } = material;
  const numbers = useMemo(() => group.items.map((i) => i.number), [group]);
  const [responses, setResponses] = useState<Record<number, ItemResponse>>({});
  const [confidence, setConfidence] = useState<Record<number, Confidence>>({});
  const [justifications, setJustifications] = useState<Record<number, string>>({});
  const [results, setResults] = useState<Map<number, CheckedItem> | null>(null);
  const [summary, setSummary] = useState<RoundResult | null>(null);
  const [activeEvidence, setActiveEvidence] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const startedAt = useRef(0);

  useEffect(() => {
    startedAt.current = Date.now();
  }, [material]);

  const judgement = isJudgementType(group.type);
  const needJustification = mode === "lesson" ? missingJustifications(group.type, responses, justifications, numbers) : [];
  const unanswered = numbers.filter((n) => !isAnswered(responses[n])).length;

  const submit = () => {
    setError(null);
    if (needJustification.length) {
      setError(`Explain why question ${needJustification.join(", ")} is NOT GIVEN before checking.`);
      return;
    }
    startTransition(async () => {
      try {
        const res = await submitGroupAction({
          mode,
          lessonType,
          slug: passage.slug,
          numbers,
          responses,
          confidence,
          justifications,
          timeMs: {},
          startedAt: startedAt.current || Date.now(),
        });
        setResults(new Map(res.items.map((i) => [i.number, i])));
        const r = { score: res.score, maxScore: res.maxScore, progress: res.progress, type: group.type };
        setSummary(r);
      } catch {
        setError("Could not check your answers. Try again.");
      }
    });
  };

  const evidenceFor = activeEvidence !== null ? results?.get(activeEvidence) : undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <PassageReader
        slug={passage.slug}
        title={passage.title}
        paragraphs={passage.paragraphs}
        activeEvidence={evidenceFor ? { number: evidenceFor.number, evidence: evidenceFor.evidence } : null}
        meta={
          <>
            <span className="rounded-full bg-accent-soft px-2.5 py-1 font-medium text-accent-strong">
              Band {passage.difficulty.toFixed(1)}
            </span>
            <span className="text-muted">{passage.topic}</span>
          </>
        }
      />
      <div className="space-y-4" data-slug={passage.slug}>
        {children}
        <QuestionGroupPractice
          group={group}
          tutorSlug={passage.slug}
          paragraphLabels={passage.paragraphs.map((p) => p.label)}
          responses={responses}
          confidence={confidence}
          results={results}
          activeEvidence={activeEvidence}
          onAnswer={(n, v) => setResponses((r) => ({ ...r, [n]: v }))}
          onConfidence={(n, v) => setConfidence((c) => ({ ...c, [n]: v }))}
          onToggleEvidence={(n) => setActiveEvidence((cur) => (cur === n ? null : n))}
          itemExtras={
            judgement
              ? (n) => {
                  const r = results?.get(n);
                  if (r?.judgementFeedback) return <JudgementNote text={r.judgementFeedback} />;
                  if (responses[n] !== "NOT_GIVEN") return null;
                  return (
                    <NotGivenJustification
                      n={n}
                      value={justifications[n] ?? ""}
                      onChange={(v) => setJustifications((j) => ({ ...j, [n]: v }))}
                      required={mode === "lesson"}
                      disabled={!!r}
                    />
                  );
                }
              : undefined
          }
        />
        {!summary ? (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={submit}
              disabled={pending}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
            >
              {pending ? "Checking…" : submitLabel}
            </button>
            {unanswered > 0 && <span className="text-sm text-muted">{unanswered} unanswered</span>}
            {error && <span className="text-sm text-danger">{error}</span>}
          </div>
        ) : (
          <RoundSummary summary={summary} mode={mode} onContinue={onDone ? () => onDone(summary) : undefined} />
        )}
      </div>
    </div>
  );
}

function RoundSummary({ summary, mode, onContinue }: { summary: RoundResult; mode: "lesson" | "mixed"; onContinue?: () => void }) {
  const pct = Math.round((summary.score / Math.max(1, summary.maxScore)) * 100);
  const passed = summary.progress?.stage === "passed";
  return (
    <div className="rounded-xl border border-accent/40 bg-surface p-4" data-testid="round-summary">
      <p className="text-sm text-muted">Score</p>
      <p className="font-reading text-3xl font-semibold text-ink" data-testid="round-score">
        {summary.score}/{summary.maxScore}
      </p>
      {mode === "lesson" &&
        (passed ? (
          <p className="mt-1 text-sm text-success" data-testid="lesson-passed">
            Lesson passed ({pct}%). You have mastered the strategy for this question type.
          </p>
        ) : (
          <p className="mt-1 text-sm text-ink">
            {pct}%: you need 80% to pass. Review the feedback above, then try a new set of questions.
          </p>
        ))}
      {onContinue && (
        <button
          type="button"
          onClick={onContinue}
          className="mt-3 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong"
        >
          {mode === "mixed" ? "Next round" : passed ? "Back to lessons" : "Try new questions"}
        </button>
      )}
    </div>
  );
}
