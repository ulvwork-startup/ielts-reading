import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BandTrend } from "@/components/progress/charts";
import { CountUp } from "@/components/motion/count-up";
import { InView } from "@/components/motion/in-view";
import { SKILL_LABELS } from "@/components/progress/progress-parts";
import { getDb } from "@/db/client";
import { dashboard } from "@/db/dashboard";
import { tutorUsage } from "@/db/tutor";
import { requireStudentId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Progress" };

export default function ProgressPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="display text-4xl sm:text-5xl text-ink">Progress</h1>
      <p className="mt-1 text-muted">Whether your practice is working, measured only from your own answers.</p>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-xl bg-surface-2" />}>
        <ProgressContent />
      </Suspense>
    </div>
  );
}

async function ProgressContent() {
  await connection();
  const db = getDb();
  const userId = await requireStudentId();
  const [d, tutor] = await Promise.all([dashboard(db, userId), tutorUsage(db, userId)]);
  const cps = d.coach.checkpoints;
  const acc = (c: { correct: number; total: number }) => Math.round((c.correct / Math.max(1, c.total)) * 100);
  const last = cps.at(-1);
  const prev = cps.at(-2);
  const delta = last && prev ? acc(last) - acc(prev) : null;
  // Weakest first; sub-skills without answers go last.
  const skills = [...d.radar].sort((a, b) => (a.mastery ?? 2) - (b.mastery ?? 2));
  const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  return (
    <div className="mt-10 space-y-12" data-testid="progress">
      {/* The answer first: are the checkpoints going up? */}
      <section className="rise" data-testid="coach-progress" aria-label="Measured progress">
        <p className="text-base font-medium text-ink">Weekly checkpoints, timed full passages</p>
        {last ? (
          <p className="display mt-2 text-6xl tabular-nums text-ink sm:text-8xl">
            {prev && <span className="text-muted">{acc(prev)}% → </span>}
            <span className="marker-full draw"><CountUp value={acc(last)} suffix="%" /></span>
          </p>
        ) : (
          <p className="display mt-2 text-5xl text-ink sm:text-6xl">Not measured yet</p>
        )}
        <div className="mt-6 grid gap-8 border-t-2 border-ink pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12">
          <div>
            {last ? (
              <>
                <p className="max-w-md font-reading text-xl leading-relaxed text-ink">
                  {delta === null
                    ? "Your first checkpoint is the baseline. Next week's shows your change."
                    : delta > 0
                      ? `Up ${delta} points on a timed full passage since the last checkpoint.`
                      : last.band > prev!.band
                        ? "The same result on a harder passage still counts as progress."
                        : "No gain since the last checkpoint, so the coach changes the plan for your next session."}
                </p>
              </>
            ) : (
              <p className="max-w-md font-reading text-xl leading-relaxed text-ink">The first timed checkpoint comes after two daily sessions; later ones are compared with it.</p>
            )}
            <Link href="/" className="mt-5 inline-flex text-sm font-medium text-accent">
              Today&apos;s session
            </Link>
          </div>
          {cps.length > 0 && (
            <ol className="space-y-3 self-center text-sm" data-testid="checkpoint-list" aria-label="Checkpoints">
              {cps.map((c, i) => {
                const dlt = i > 0 ? acc(c) - acc(cps[i - 1]) : null;
                return (
                  <li key={c.date} className="grid grid-cols-[3.5rem_4.5rem_1fr_5.5rem] items-center gap-3">
                    <span className="tabular-nums text-muted">{fmt(c.date)}</span>
                    <span className="text-muted">Band {c.band.toFixed(1)}</span>
                    <span className="block h-2.5 overflow-hidden rounded-full bg-surface-2">
                      <span className="fill-in block h-full rounded-full bg-ink" style={{ width: `${acc(c)}%`, animationDelay: `${150 + i * 80}ms` }} />
                    </span>
                    <span className="text-right tabular-nums text-ink">
                      {c.correct}/{c.total}
                      {dlt !== null && <span className={dlt > 0 ? "text-success" : "text-muted"}> {dlt > 0 ? `+${dlt}` : dlt}</span>}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>

      <div className="rise grid grid-cols-2 gap-y-6 border-y border-line py-6 sm:grid-cols-4" style={{ ["--i" as string]: 1 }}>
        {[
          { k: "Path level", v: d.level !== null ? `Band ${d.level.toFixed(1)}` : "—", t: "level" },
          { k: "Questions answered", v: String(d.totals.questions), t: "questions" },
          { k: "Mock tests", v: String(d.totals.mocks), t: "mocks" },
          { k: "Words in your deck", v: String(d.totals.words), t: "words" },
        ].map((x) => (
          <div
            key={x.t}
            className="min-w-0"
            data-testid={`stat-${x.t}`}
          >
            <p className="text-sm text-muted">{x.k}</p>
            <p className="display mt-1 text-4xl tabular-nums text-ink">{x.v}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <section className="rise rounded-2xl border border-line bg-surface p-5 sm:p-6" style={{ ["--i" as string]: 2 }}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-semibold text-ink">Sub-skills, weakest first</h2>
            <Link href="/skills" className="text-sm font-medium text-accent hover:text-accent-strong">
              Skill map
            </Link>
          </div>
          <p className="mt-0.5 text-sm text-muted">Mastery from all your answers. The line marks 80%.</p>
          <ul className="mt-4 space-y-3" data-testid="skill-bars">
            {skills.map((x) => {
              const v = x.mastery === null ? null : Math.round(x.mastery * 100);
              return (
                <li key={x.skill} className="grid grid-cols-[minmax(0,10.5rem)_1fr_3rem] items-center gap-3 text-sm sm:grid-cols-[minmax(0,12rem)_1fr_3rem]">
                  <span className="truncate text-ink">{SKILL_LABELS[x.skill]}</span>
                  <span className="relative h-2.5 rounded-full bg-surface-2" title={v === null ? "No answers yet" : `${v}% from ${x.attempts} answers`}>
                    {v !== null && (
                      <span
                        className={`fill-in absolute inset-y-0 left-0 rounded-full ${v < 60 ? "bg-danger" : v < 80 ? "bg-accent" : "bg-success"}`}
                        style={{ width: `max(4px, ${v}%)` }}
                      />
                    )}
                    <span className="absolute -top-1 bottom-[-4px] left-[80%] w-px bg-muted/60" aria-hidden />
                  </span>
                  <span className="text-right tabular-nums text-ink">{v === null ? <span className="text-muted">—</span> : `${v}%`}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rise rounded-2xl border border-line bg-surface p-5 sm:p-6" style={{ ["--i" as string]: 3 }}>
          <h2 className="font-semibold text-ink">Estimated band</h2>
          <p className="mt-0.5 text-sm text-muted">From placement tests (●) and mock tests (■). Estimates, not official scores.</p>
          {d.bandTrend.length >= 2 ? (
            <BandTrend points={d.bandTrend} target={d.targetBand} />
          ) : d.bandTrend.length === 1 ? (
            <div className="mt-5">
              <p className="text-4xl font-semibold tabular-nums tracking-tight text-ink">Band {d.bandTrend[0].band.toFixed(1)}</p>
              <p className="mt-1 text-sm text-muted">
                {d.bandTrend[0].source === "mock" ? "Mock test" : "Placement test"}, {fmt(d.bandTrend[0].date)}
                {d.targetBand !== null && ` · target ${d.targetBand.toFixed(1)}`}
              </p>
              <p className="mt-4 text-sm text-ink">
                One result is a point, not a trend. A{" "}
                <Link href="/mock" className="font-medium text-accent hover:text-accent-strong">
                  mock test
                </Link>{" "}
                adds the next one.
              </p>
            </div>
          ) : (
            <p className="mt-6 text-sm text-ink">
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
      </div>

      <InView className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2" amount={0.2}>
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-semibold text-ink">Recent sessions</h2>
          {d.coach.sessions.length ? (
            <ul className="mt-3 divide-y divide-line text-sm" data-testid="session-list">
              {d.coach.sessions.map((x) => (
                <li key={x.date} className="flex gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span className="w-12 shrink-0 tabular-nums text-muted">{fmt(x.date)}</span>
                  <span className="min-w-0">
                    {x.target && <span className="block font-medium text-ink">{x.target}</span>}
                    <span className="block text-muted">{x.target ? (x.line ?? "").replace(/^[^:]{2,40}:\s*/, "") : x.line}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">No coached sessions yet.</p>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6" data-testid="streak">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold text-ink">Practice rhythm</h2>
            <p className="text-sm text-ink">
              <span data-testid="streak-week">{d.streak.thisWeek} of the last 7 days</span>
            </p>
          </div>
          <ol className="mt-3 flex gap-1.5" aria-label="Last 14 days">
            {d.activity.map((a, i) => (
              <li
                key={a.date}
                style={{ ["--i" as string]: i }}
                title={`${a.date}: ${a.active ? "practised" : "no practice"}`}
                className={`rise h-7 flex-1 rounded ${a.active ? "bg-accent" : "bg-surface-2"}`}
                data-active={a.active}
              />
            ))}
          </ol>
          <p className="mt-2 text-sm text-muted">A little most days beats a lot once a week. Missing a day is fine.</p>
          <h3 className="mt-5 text-sm text-muted">Milestones, earned by measured improvement</h3>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2" data-testid="badges">
            {d.badges.map((b) => (
              <li key={b.key} className={`flex items-center gap-2 text-sm ${b.earned ? "text-ink" : "text-muted"}`}>
                <span
                  aria-hidden
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] ${b.earned ? "bg-success text-surface" : "border border-line"}`}
                >
                  {b.earned ? "✓" : ""}
                </span>
                {b.label}
              </li>
            ))}
          </ul>
        </section>
      </InView>

      <p className="text-xs text-muted" data-testid="tutor-usage">
        AI tutor today: {tutor.today} of {tutor.limit} messages used.
      </p>
    </div>
  );
}
