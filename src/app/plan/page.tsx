import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PlanForm } from "@/components/plan/plan-form";
import { getDb } from "@/db/client";
import { currentPlan } from "@/db/dashboard";
import { requireStudentId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Study plan" };

const PACE_STYLE = { on_track: "text-success", reached: "text-success", stretch: "text-ink", tight: "text-danger", placement: "text-ink" } as const;

export default function PlanPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="display text-4xl sm:text-5xl text-ink">Study plan</h1>
      <p className="mt-1 text-muted">Short daily sessions are worth more than long, rare ones: a little every day, mixing skills, with regular tests.</p>
      <Suspense fallback={<div className="mt-8 h-64 animate-pulse rounded-xl bg-surface-2" />}>
        <PlanContent />
      </Suspense>
    </div>
  );
}

async function PlanContent() {
  await connection();
  const current = await currentPlan(getDb(), (await requireStudentId()));
  return (
    <div className="mt-8 space-y-6">
      <PlanForm initial={current?.settings ?? null} />
      {current && (
        <section data-testid="plan">
          <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap gap-x-10 gap-y-2 text-sm">
              <p>
                <span className="block text-xs text-muted">Target</span>
                <span className="font-reading text-2xl font-semibold text-ink">Band {current.plan.targetBand.toFixed(1)}</span>
              </p>
              {current.plan.daysLeft !== null && (
                <p>
                  <span className="block text-xs text-muted">Exam in</span>
                  <span className="font-reading text-2xl font-semibold text-ink" data-testid="plan-days-left">
                    {current.plan.daysLeft} days
                  </span>
                </p>
              )}
              {current.plan.gap !== null && (
                <p>
                  <span className="block text-xs text-muted">To go</span>
                  <span className="font-reading text-2xl font-semibold text-ink">{current.plan.gap.toFixed(1)} bands</span>
                </p>
              )}
            </div>
            <p className={`mt-3 text-sm ${PACE_STYLE[current.plan.pace]}`} data-testid="plan-message">
              {current.plan.message}
            </p>
          </div>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="plan-days">
            {current.plan.days.map((d, i) => (
              <li key={d.date} className={`rounded-xl border bg-surface p-4 ${i === 0 ? "border-accent" : "border-line"}`} data-testid={i === 0 ? "plan-today" : undefined}>
                <p className="flex items-baseline justify-between text-sm">
                  <span className="font-semibold text-ink">{i === 0 ? "Today" : d.weekday}</span>
                  <span className="text-xs text-muted">
                    {new Date(`${d.date}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · {d.minutes} min
                  </span>
                </p>
                <ul className="mt-2 space-y-1 text-sm">
                  {d.tasks.map((t, k) => (
                    <li key={k} className="flex justify-between gap-2">
                      <Link href={t.href} className="text-ink hover:text-accent hover:underline">
                        {t.label}
                      </Link>
                      <span className="shrink-0 tabular-nums text-muted">{t.minutes}′</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
