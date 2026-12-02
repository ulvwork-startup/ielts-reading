"use client";

import { useState, useTransition } from "react";
import { saveReflectionAction } from "@/app/passages/[slug]/actions";
import type { GradedItem } from "@/db/practice";
import { describeResponse } from "@/lib/practice/display";
import { MIN_JUSTIFICATION_LENGTH } from "@/lib/lessons/not-given";
import { ERROR_TYPE_LABELS, ERROR_TYPES, type ErrorType } from "@/lib/practice/errors";

/** Feedback for one item after submitting: verdict, evidence, tip and reflection (features 11, 13, 14). */
export function ItemFeedback({
  result,
  evidenceActive,
  onToggleEvidence,
  onReflected,
}: {
  result: GradedItem;
  evidenceActive: boolean;
  onToggleEvidence: () => void;
  /** Coach: explanation required; called with the item number once it is saved. */
  onReflected?: (number: number) => void;
}) {
  const label = result.number === result.lastNumber ? `${result.number}` : `${result.number}–${result.lastNumber}`;
  const hasEvidence = result.evidence.length > 0;

  return (
    <div
      className={`mt-2 rounded-lg border p-3 text-sm ${
        result.correct ? "border-success/40 bg-success/5" : "border-danger/40 bg-danger/5"
      }`}
      data-testid={`feedback-${result.number}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={`font-semibold ${result.correct ? "text-success" : "text-danger"}`}>
          {result.correct ? "✓ Correct" : result.marksAwarded > 0 ? `◐ ${result.marksAwarded}/${result.maxMarks} marks` : "✗ Incorrect"}
        </span>
        {!result.correct && (
          <>
            <span className="text-muted">
              Your answer: <span className="text-ink">{describeResponse(result.response)}</span>
            </span>
            <span className="text-muted">
              Correct: <span className="font-medium text-ink">{result.correctAnswer}</span>
            </span>
          </>
        )}
        {hasEvidence ? (
          <button
            type="button"
            onClick={onToggleEvidence}
            className="ml-auto text-xs font-medium text-accent hover:underline"
            aria-pressed={evidenceActive}
          >
            {evidenceActive ? "Hide evidence" : `Show evidence for ${label}`}
          </button>
        ) : (
          <span className="ml-auto text-xs text-muted">No evidence in the text</span>
        )}
      </div>

      {evidenceActive && hasEvidence && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="rounded-md bg-surface p-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">The question says</p>
            <p className="mt-1">{result.prompt}</p>
          </div>
          <div className="rounded-md bg-surface p-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">The text says</p>
            {result.evidence.map((e, i) => (
              <p key={i} className="mt-1 font-reading">
                <span className="mr-1 font-sans text-xs font-bold text-accent">{e.paragraph}</span>“{e.quote}”
              </p>
            ))}
          </div>
        </div>
      )}

      {!hasEvidence && result.correctAnswer === "NOT GIVEN" && !result.correct && (
        <p className="mt-2 text-muted">
          The passage never says this either way, so the answer is NOT GIVEN. Look for information that is simply
          missing, not contradicted.
        </p>
      )}

      {!result.correct && result.tip && <p className="mt-2 text-muted">💡 {result.tip}</p>}
      {!result.correct && <Reflection result={result} onReflected={onReflected} />}
    </div>
  );
}

function Reflection({ result, onReflected }: { result: GradedItem; onReflected?: (number: number) => void }) {
  const [errorType, setErrorType] = useState<ErrorType>(result.errorType ?? "unknown");
  const [explanation, setExplanation] = useState("");
  const [status, setStatus] = useState<"idle" | "saved" | "error" | "short">("idle");
  const [pending, startTransition] = useTransition();

  const required = onReflected !== undefined;
  const tooShort = required && explanation.trim().length < MIN_JUSTIFICATION_LENGTH;
  const save = () =>
    startTransition(async () => {
      if (tooShort) return setStatus("short");
      try {
        await saveReflectionAction({ answerId: result.answerId, errorType, explanation });
        setStatus("saved");
        onReflected?.(result.number);
      } catch {
        setStatus("error");
      }
    });

  return (
    <div className="mt-3 border-t border-line pt-3">
      <p className="text-xs font-semibold text-ink">Why did you get this wrong?</p>
      {required && <p className="text-[11px] text-muted">Explain it yourself first: then the tutor can help.</p>}
      <div className="mt-1.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Reason">
        {ERROR_TYPES.filter((t) => t !== "unknown").map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={errorType === t}
            onClick={() => {
              setErrorType(t);
              setStatus("idle");
            }}
            className={`rounded-full border px-2.5 py-1 text-xs ${
              errorType === t ? "border-accent bg-accent-soft text-accent-strong" : "border-line text-muted hover:border-accent"
            }`}
          >
            {ERROR_TYPE_LABELS[t]}
          </button>
        ))}
      </div>
      <label className="mt-2 block text-xs text-muted" htmlFor={`explain-${result.answerId}`}>
        In your own words: why is “{result.correctAnswer}” right?
      </label>
      <textarea
        id={`explain-${result.answerId}`}
        aria-label={`Explain question ${result.number}`}
        value={explanation}
        onChange={(e) => {
          setExplanation(e.target.value);
          setStatus("idle");
        }}
        rows={2}
        maxLength={2000}
        className="mt-1 w-full rounded-md border border-line bg-surface px-2 py-1.5 text-ink outline-none focus:border-accent"
      />
      <div className="mt-1.5 flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
        >
          {pending ? "Saving…" : required ? "Save my explanation" : "Save to my mistakes"}
        </button>
        {status === "saved" && <span className="text-xs text-success">Saved</span>}
        {status === "error" && <span className="text-xs text-danger">Could not save. Try again.</span>}
        {status === "short" && <span className="text-xs text-danger">Write at least {MIN_JUSTIFICATION_LENGTH} characters.</span>}
      </div>
    </div>
  );
}
