import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BandTrend, SkillRadar } from "@/components/progress/charts";
import { SKILL_LABELS } from "@/components/progress/progress-parts";
import { getDb } from "@/db/client";
import { dashboard } from "@/db/dashboard";
import { LOCAL_USER_ID } from "@/db/practice";
import { tutorUsage } from "@/db/tutor";

export const metadata: Metadata = { title: "Progress" };

export default function ProgressPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="font-reading text-3xl font-semibold text-ink">Progress</h1>
      <p className="mt-1 text-muted">Where you are, how you are moving, and how regularly you practise.</p>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-xl bg-surface-2" />}>
        <ProgressContent />
      </Suspense>
    </div>
  );
}

async function ProgressContent() {
  await connection();
  const db = getDb();
  const [d, tutor] = await Promise.all([dashboard(db, LOCAL_USER_ID), tutorUsage(db, LOCAL_USER_ID)]);
  const radar = d.radar.map((r) => ({ label: SKILL_LABELS[r.skill], value: r.mastery === null ? 0 : Math.round(r.mastery * 100), attempts: r.attempts }));

  return (
    <div className="mt-8 space-y-6" data-testid="progress">
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { k: "Path level", v: d.level !== null ? `Band ${d.level.toFixed(1)}` : "—", t: "level" },
          { k: "Questions answered", v: String(d.totals.questions), t: "questions" },
          { k: "Mock tests", v: String(d.totals.mocks), t: "mocks" },
          { k: "Words in your deck", v: String(d.totals.words), t: "words" },
        ].map((x) => (
          <div key={x.t} className="rounded-xl border border-line bg-surface p-4" data-testid={`stat-${x.t}`}>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">{x.k}</p>
            <p className="font-reading text-3xl font-semibold text-ink">{x.v}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="font-semibold text-ink">Estimated band over time</h2>
          <p className="text-xs text-muted">From placement tests (●) and mock tests (■). Estimates, not official scores.</p>
          {d.bandTrend.length ? (
            <BandTrend points={d.bandTrend} target={d.targetBand} />
          ) : (
            <p className="mt-6 text-sm text-muted">
              No results yet: take the{" "}
              <Link href="/placement" className="text-accent hover:underline">
                placement test
              </Link>{" "}
              or a{" "}
              <Link href="/mock" className="text-accent hover:underline">
                mock test
              </Link>
              .
            </p>
          )}
        </section>
        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="font-semibold text-ink">Sub-skills</h2>
          <p className="text-xs text-muted">Mastery from all your answers. Details on the <Link href="/skills" className="text-accent hover:underline">skill map</Link>.</p>
          <SkillRadar data={radar} />
        </section>
      </div>

      <section className="rounded-xl border border-line bg-surface p-5" data-testid="streak">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold text-ink">Practice rhythm</h2>
          <p className="text-sm text-ink">
            <span data-testid="streak-week">{d.streak.thisWeek} of the last 7 days</span>
            {d.streak.current > 1 && <span className="text-muted"> · {d.streak.current} days in a row</span>}
          </p>
        </div>
        <ol className="mt-3 flex gap-1.5" aria-label="Last 14 days">
          {d.activity.map((a) => (
            <li
              key={a.date}
              title={`${a.date}: ${a.active ? "practised" : "no practice"}`}
              className={`h-7 flex-1 rounded ${a.active ? "bg-accent" : "bg-surface-2"}`}
              data-active={a.active}
            />
          ))}
        </ol>
        <p className="mt-2 text-xs text-muted">A little most days beats a lot once a week. Missing a day is fine: just pick up again tomorrow.</p>
        <ul className="mt-4 flex flex-wrap gap-2" data-testid="badges">
          {d.badges.map((b) => (
            <li key={b.key} className={`rounded-full border px-3 py-1 text-xs ${b.earned ? "border-accent bg-accent-soft text-accent-strong" : "border-line text-muted"}`}>
              {b.earned ? "✓ " : ""}
              {b.label}
            </li>
          ))}
        </ul>
      </section>

      <p className="text-xs text-muted" data-testid="tutor-usage">
        AI tutor today: {tutor.today}/{tutor.limit} messages · {tutor.replies} replies so far, total cost ${tutor.totalCost.toFixed(4)} (OpenRouter).
      </p>
    </div>
  );
}
