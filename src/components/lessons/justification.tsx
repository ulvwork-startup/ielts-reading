"use client";

import { MIN_JUSTIFICATION_LENGTH } from "@/lib/lessons/not-given";

/** Asks the learner to justify a NOT GIVEN answer (feature 9). */
export function NotGivenJustification({
  n,
  value,
  onChange,
  required,
  disabled,
}: {
  n: number;
  value: string;
  onChange: (v: string) => void;
  required: boolean;
  disabled: boolean;
}) {
  const short = value.trim().length < MIN_JUSTIFICATION_LENGTH;
  return (
    <div className="mt-2 rounded-md border border-accent/40 bg-accent-soft/40 p-2.5">
      <label htmlFor={`why-ng-${n}`} className="text-xs font-semibold text-accent-strong">
        Why NOT GIVEN? {required ? "(required)" : "(optional)"}
      </label>
      <p className="text-[11px] text-muted">
        Say which part of the text deals with this topic and why it neither confirms nor contradicts the claim.
      </p>
      <textarea
        id={`why-ng-${n}`}
        aria-label={`Why is question ${n} NOT GIVEN?`}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        maxLength={2000}
        className="mt-1 w-full rounded border border-line bg-surface px-2 py-1 text-sm text-ink outline-none focus:border-accent disabled:opacity-70"
      />
      {required && short && !disabled && (
        <p className="text-[11px] text-danger">Write at least {MIN_JUSTIFICATION_LENGTH} characters.</p>
      )}
    </div>
  );
}

export function JudgementNote({ text }: { text: string }) {
  return (
    <p className="mt-2 rounded-md bg-surface-2 px-3 py-2 text-sm text-ink" data-testid="judgement-feedback">
      🧭 {text}
    </p>
  );
}
