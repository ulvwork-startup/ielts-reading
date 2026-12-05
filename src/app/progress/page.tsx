import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BandTrend, SkillRadar } from "@/components/progress/charts";
import { SKILL_LABELS } from "@/components/progress/progress-parts";
import { getDb } from "@/db/client";
import { dashboard } from "@/db/dashboard";
import { tutorUsage } from "@/db/tutor";
import { requireUserId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Progress" };

export default function ProgressPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Progress</h1>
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
  const [d, tutor] = await Promise.all([dashboard(db, (await requireUserId())), tutorUsage(db, (await requireUserId()))]);
  const radar = d.radar.map((r) => ({ label: SKILL_LABELS[r.skill], value: r.mastery === null ? 0 : Math.round(r.mastery * 100), attempts: r.attempts }));

  return (
    <div className="mt-8 space-y-6" data-testid="progress">
      <div className="rise grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-surface sm:grid-cols-4">
        {[
          { k: "Path level", v: d.level !== null ? `Band ${d.level.toFixed(1)}` : "—", t: "level" },
          { k: "Questions answered", v: String(d.totals.questions), t: "questions" },
          { k: "Mock tests", v: String(d.totals.mocks), t: "mocks" },
          { k: "Words in your deck", v: String(d.totals.words), t: "words" },
        ].map((x, i) => (
          <div
            key={x.t}
            className={`p-5 sm:p-6 ${i % 2 === 1 ? "border-l border-line" : ""} ${i >= 2 ? "border-t border-line sm:border-t-0" : ""} ${i === 2 ? "sm:border-l" : ""}`}
            data-testid={`stat-${x.t}`}
          >
            <p className="text-sm text-muted">{x.k}</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-ink">{x.v}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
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
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-semibold text-ink">Sub-skills</h2>
          <p className="text-xs text-muted">Mastery from all your answers. Details on the <Link href="/skills" className="text-accent hover:underline">skill map</Link>.</p>
          <SkillRadar data={radar} />
        </section>
      </div>

      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6" data-testid="coach-progress">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold text-ink">Measured progress</h2>
          <Link href="/today" className="text-sm text-accent hover:underline">
            Today&apos;s session
          </Link>
        </div>
        <div className="mt-3 grid gap-6 lg:grid-cols-2">
          <div>
            <h3 className="text-sm font-medium text-muted">Weekly checkpoints</h3>
            {d.coach.checkpoints.length ? (
              <ol className="mt-2 space-y-1.5 text-sm" data-testid="checkpoint-list">
                {d.coach.checkpoints.map((c, i) => {
                  const prev = d.coach.checkpoints[i - 1];
                  const acc = Math.round((c.correct / Math.max(1, c.total)) * 100);
                  const delta = prev ? acc - Math.round((prev.correct / Math.max(1, prev.total)) * 100) : null;
                  return (
                    <li key={c.date} className="flex items-center gap-3">
                      <span className="w-24 text-muted">{c.date.slice(0, 10)}</span>
                      <span className="w-20 text-muted">Band {c.band.toFixed(1)}</span>
                      <span className="flex-1">
                        <span className="block h-2 overflow-hidden rounded-full bg-surface-2">
                          <span className="fill-in block h-2 rounded-full bg-accent" style={{ width: `${acc}%`, animationDelay: `${150 + i * 80}ms` }} />
                        </span>
                      </span>
                      <span className="w-24 text-right tabular-nums text-ink">
                        {c.correct}/{c.total}
                        {delta !== null && <span className={delta > 0 ? "text-success" : "text-muted"}> {delta > 0 ? `+${delta}` : delta}</span>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-muted">The first timed checkpoint comes after two daily sessions.</p>
            )}
          </div>
          <div>
            <h3 className="text-sm font-medium text-muted">Recent sessions</h3>
            {d.coach.sessions.length ? (
              <ul className="mt-2 space-y-2 text-sm" data-testid="session-list">
                {d.coach.sessions.map((x) => (
                  <li key={x.date}>
                    <span className="text-muted">{x.date.slice(0, 10)} · </span>
                    <span className="text-ink">{x.line}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">No coached sessions yet.</p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6" data-testid="streak">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold text-ink">Practice rhythm</h2>
          <p className="text-sm text-ink">
            <span data-testid="streak-week">{d.streak.thisWeek} of the last 7 days</span>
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
        <p className="mt-4 text-xs text-muted">Milestones are earned by measured improvement, not by how many days you log in.</p>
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
