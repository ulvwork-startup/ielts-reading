"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { savePlanAction } from "@/app/plan/actions";
import { DAILY_MINUTES } from "@/lib/plan/plan";
import type { PlanSettings } from "@/db/dashboard";

const BANDS = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];

export function PlanForm({ initial }: { initial: PlanSettings | null }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(savePlanAction, { error: null });
  const submitted = useRef(false);

  useEffect(() => {
    if (submitted.current && !pending && !state.error) router.refresh();
  }, [pending, state, router]);

  return (
    <form
      action={(fd) => {
        submitted.current = true;
        action(fd);
      }}
      className="flex flex-wrap items-end gap-4 rounded-xl border border-line bg-surface p-5"
      data-testid="plan-form"
    >
      <label className="text-sm text-ink">
        <span className="block text-xs font-medium uppercase tracking-wide text-muted">Target band</span>
        <select name="targetBand" defaultValue={initial?.targetBand ?? 7} className="mt-1 rounded-lg border border-line bg-surface px-3 py-2">
          {BANDS.map((b) => (
            <option key={b} value={b}>
              {b.toFixed(1)}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm text-ink">
        <span className="block text-xs font-medium uppercase tracking-wide text-muted">Exam date (optional)</span>
        <input type="date" name="examDate" defaultValue={initial?.examDate ?? ""} className="mt-1 rounded-lg border border-line bg-surface px-3 py-2" />
      </label>
      <fieldset className="text-sm text-ink">
        <legend className="text-xs font-medium uppercase tracking-wide text-muted">Minutes a day</legend>
        <div className="mt-1 flex gap-1">
          {DAILY_MINUTES.map((m) => (
            <label key={m} className="flex cursor-pointer items-center gap-1 rounded-lg border border-line px-3 py-2 has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
              <input type="radio" name="dailyMinutes" value={m} defaultChecked={(initial?.dailyMinutes ?? 30) === m} className="sr-only" />
              {m}
            </label>
          ))}
        </div>
      </fieldset>
      <button type="submit" disabled={pending} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60">
        {pending ? "Saving…" : initial ? "Update my plan" : "Make my plan"}
      </button>
      {state.error && <p className="w-full text-sm text-danger">{state.error}</p>}
    </form>
  );
}
