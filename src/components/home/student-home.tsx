import Link from "next/link";
import { BandScale } from "@/components/shell/band-scale";
import { CountUp } from "@/components/motion/count-up";
import { pct, type CheckpointResult } from "@/lib/coach/coach";
import type { TodayPreview } from "@/db/coach";

/**
 * The signed-in learner's home (Pattern 4, dashboard), in the highlighter language (docs/DESIGN.md):
 * today's focus is the headline, marked with the highlighter; the reason, the two numbers that
 * matter and the one button sit right under it; what is due is marked in the two marker colours.
 * Below, on the paper itself (no card kit), where the learner is and how the week is going.
 */

const DAILY_STEPS = ["Why this focus", "Learn from a mistake", "Targeted practice", "Timed passage", "Review"] as const;

const STAGE_LABEL: Record<string, string> = {
  diagnose: "Why this focus",
  teach: "Learn from a mistake",
  practice: "Targeted practice",
  transfer: "Timed passage",
  review: "Review",
  checkpoint: "Checkpoint passage",
  summary: "Summary",
};

export type RecentSession = { id: number; kind: string; target: string | null; line: string | null; finishedAt: Date | null };

export type StudentHomeData = {
  first: string;
  date: string;
  greeting: string;
  level: number;
  goal: number | null;
  preview: TodayPreview | null;
  wordsDue: number;
  mistakes: { due: number; total: number };
  checkpoints: CheckpointResult[];
  recent: RecentSession[];
  now: number;
  startAction: () => Promise<void>;
  classBanner: React.ReactNode;
};

const DAY = 24 * 60 * 60 * 1000;
const i = (n: number) => ({ ["--i" as string]: n });

export function StudentHome(d: StudentHomeData) {
  const p = d.preview;
  const title =
    p?.kind === "daily" ? p.label : p?.kind === "resume" ? (p.label ?? "Today's session") : p?.kind === "checkpoint" ? "Weekly checkpoint" : "Today's session";
  const kicker =
    p?.kind === "resume"
      ? `In progress · ${STAGE_LABEL[p.stage] ?? p.stage}`
      : p?.kind === "daily" && p.doneToday
        ? "Done for today. Next focus"
        : p?.kind === "checkpoint"
          ? "Today, instead of a focus"
          : "Today's focus";
  const reason =
    p?.kind === "checkpoint"
      ? "A timed full passage at your level. The result is compared with your last checkpoint, so you see whether your practice is working."
      : (p?.message ?? "The coach picks one focus from your answers and teaches it from your own mistakes.");

  return (
    <div>
      <div className="rise flex items-baseline justify-between gap-4 text-sm text-muted">
        <p>
          {d.date} · {d.greeting}, {d.first}
        </p>
        <Link href="/path" className="font-medium text-ink tabular-nums hover:underline">
          Band {d.level.toFixed(1)}
          {d.goal !== null && d.goal > d.level && <span className="text-muted"> → {d.goal.toFixed(1)}</span>}
        </Link>
      </div>

      {d.classBanner}

      {/* The headline: today's focus, marked with the highlighter. */}
      <section className="mt-8 sm:mt-12" data-testid="today-focus" aria-labelledby="focus-title">
        <p className="rise text-base font-medium text-ink" style={i(1)}>
          {kicker}
        </p>
        <h1 id="focus-title" className="display rise mt-2 max-w-4xl text-[2.75rem] text-ink sm:text-7xl" style={i(1)}>
          <span className="marker-full draw">{title}</span>
        </h1>

        <div className="rise mt-8 grid gap-8 border-t-2 border-ink pt-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-12" style={i(2)}>
          <div className="min-w-0">
            <p className="max-w-xl font-reading text-xl leading-relaxed text-ink sm:text-[1.375rem]">{reason}</p>
            {p?.kind === "daily" && p.planChange && <p className="mt-3 max-w-xl rounded-lg bg-warn px-3 py-2 text-sm text-warn-ink">{p.planChange}</p>}
            {p?.kind === "daily" && p.doneToday && (
              <p className="mt-3 text-sm text-muted">You finished today&apos;s session. Another one is optional: practice spread over days sticks better.</p>
            )}
            {p?.kind === "checkpoint" && <p className="mt-3 text-sm text-muted">{p.note}</p>}

            <form action={d.startAction} className="mt-7" data-testid="home-start">
              <button
                type="submit"
                className="group inline-flex h-14 w-full items-center justify-center gap-3 rounded-full bg-ink px-7 text-base font-semibold text-highlight hover:bg-black sm:w-auto"
              >
                {p?.kind === "resume" ? "Continue today's session" : "Start today's session"}
                <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" className="transition-transform duration-200 group-hover:translate-x-0.5">
                  <path d="M4 10h11M11 5.5 15.5 10 11 14.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <p className="mt-3 text-sm text-muted">
                {p?.kind === "checkpoint" ? "One full passage, 20 minutes, a measured result." : "One focus, about 20–25 minutes, a measured result."}
              </p>
            </form>
          </div>

          <div className="min-w-0">
            {p?.kind === "daily" && <Numbers before={p.before} mastery={p.mastery} />}
            {p?.kind === "resume" && <Steps steps={p.stages.filter((s) => s !== "summary").map((s) => STAGE_LABEL[s] ?? s)} at={p.stages.indexOf(p.stage)} />}
            {p?.kind === "checkpoint" && <LastCheckpoints checkpoints={d.checkpoints} />}
            <Due wordsDue={d.wordsDue} mistakes={d.mistakes} />
          </div>
        </div>

        {p?.kind === "daily" && (
          <div className="rise mt-10 hidden sm:block" style={i(3)}>
            <Steps steps={[...DAILY_STEPS]} at={-1} />
          </div>
        )}
      </section>

      {/* Below the fold: on the paper itself, no boxes. */}
      <div className="rise mt-14 grid gap-12 border-t border-line pt-8 lg:grid-cols-2 lg:gap-16" style={i(4)}>
        <section aria-labelledby="where" className="min-w-0">
          <div className="flex items-baseline justify-between">
            <h2 id="where" className="text-lg font-semibold text-ink">
              Where you are
            </h2>
            <Link href="/path" className="text-sm font-medium text-accent">
              My path
            </Link>
          </div>
          <div className="mt-4 px-1 sm:px-0">
            <BandScale level={d.level} goal={d.goal} />
          </div>
        </section>
        <Week checkpoints={d.checkpoints} recent={d.recent} now={d.now} />
      </div>
    </div>
  );
}

function Numbers({ before, mastery }: { before: { correct: number; total: number }; mastery: number | null }) {
  const acc = before.total ? before.correct / before.total : null;
  return (
    <dl className="grid grid-cols-2 gap-6">
      <div>
        <dd className="display text-6xl tabular-nums text-ink sm:text-7xl">{acc === null ? pct(acc) : <CountUp value={acc * 100} suffix="%" />}</dd>
        <dt className="mt-2 text-sm text-muted">
          Recent accuracy{before.total > 0 && ` · ${before.correct} of ${before.total}`}
        </dt>
      </div>
      <div>
        <dd className="display text-6xl tabular-nums text-ink sm:text-7xl">{mastery === null ? pct(mastery) : <CountUp value={mastery * 100} suffix="%" />}</dd>
        <dt className="mt-2 text-sm text-muted">Mastery of this type</dt>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
          <div className="fill-in h-full rounded-full bg-ink" style={{ width: `${Math.round((mastery ?? 0) * 100)}%` }} />
        </div>
      </div>
    </dl>
  );
}

function Steps({ steps, at }: { steps: string[]; at: number }) {
  return (
    <ol className="grid gap-3" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }} aria-label="Session steps">
      {steps.map((s, n) => (
        <li key={s} className="min-w-0" aria-current={n === at ? "step" : undefined}>
          <div className={`h-1 rounded-full ${n < at ? "bg-ink" : n === at ? "bg-highlight" : "bg-surface-2"}`} aria-hidden />
          <p className={`mt-2 text-sm leading-snug ${n === at ? "font-semibold text-ink" : n < at ? "text-ink" : "text-muted"}`}>
            <span className="tabular-nums">{n + 1}</span> {s}
          </p>
        </li>
      ))}
    </ol>
  );
}

function LastCheckpoints({ checkpoints }: { checkpoints: CheckpointResult[] }) {
  const cps = [...checkpoints].sort((a, b) => a.at - b.at).slice(-2);
  if (!cps.length) return null;
  return (
    <div>
      <p className="display text-6xl tabular-nums text-ink">
        {cps.map((c) => pct(c.correct / Math.max(1, c.total))).join(" → ")}
      </p>
      <p className="mt-2 text-sm text-muted">Your last checkpoints</p>
    </div>
  );
}

function Due({ wordsDue, mistakes }: { wordsDue: number; mistakes: { due: number; total: number } }) {
  return (
    <ul className="mt-8 space-y-3" aria-label="Due now">
      <li>
        <Link href="/mistakes" className="group flex items-baseline gap-3">
          <span className="w-12 shrink-0 text-right text-2xl font-extrabold tabular-nums text-ink">{mistakes.due}</span>
          <span className="text-ink underline decoration-marker-pink decoration-[5px] underline-offset-4 group-hover:decoration-[9px]">
            {mistakes.due === 1 ? "mistake to retry" : "mistakes to retry"}
          </span>
          <span className="hidden text-sm text-muted sm:inline">of {mistakes.total} in your log</span>
        </Link>
      </li>
      <li>
        <Link href="/words" className="group flex items-baseline gap-3">
          <span className="w-12 shrink-0 text-right text-2xl font-extrabold tabular-nums text-ink">{wordsDue}</span>
          <span className="text-ink underline decoration-marker-cyan decoration-[5px] underline-offset-4 group-hover:decoration-[9px]">
            {wordsDue === 1 ? "word to review" : "words to review"}
          </span>
        </Link>
      </li>
    </ul>
  );
}

function Week({ checkpoints, recent, now }: { checkpoints: CheckpointResult[]; recent: RecentSession[]; now: number }) {
  const cps = [...checkpoints].sort((a, b) => a.at - b.at);
  const last = cps.at(-1);
  const prev = cps.at(-2);
  const acc = (c: CheckpointResult) => c.correct / Math.max(1, c.total);
  const nextIn = last ? Math.max(0, Math.ceil((last.at + 7 * DAY - now) / DAY)) : null;
  return (
    <section aria-labelledby="week" className="min-w-0">
      <div className="flex items-baseline justify-between">
        <h2 id="week" className="text-lg font-semibold text-ink">
          This week
        </h2>
        <Link href="/progress" className="text-sm font-medium text-accent">
          Progress
        </Link>
      </div>
      <div className="mt-4 flex items-baseline justify-between gap-4">
        {last ? (
          <p className="text-3xl font-extrabold tabular-nums tracking-tight text-ink">
            {prev && <span className="text-muted">{pct(acc(prev))} → </span>}
            <span className="marker">{pct(acc(last))}</span>
          </p>
        ) : (
          <p className="text-ink">Your first checkpoint comes after two daily sessions.</p>
        )}
        {last && <p className="text-sm text-muted">{nextIn === 0 ? "Checkpoint due" : `Checkpoint in ${nextIn} day${nextIn === 1 ? "" : "s"}`}</p>}
      </div>
      {recent.length > 0 && (
        <ul className="mt-5 divide-y divide-line border-t border-line">
          {recent.map((r) => (
            <li key={r.id} className="flex gap-4 py-3 text-sm">
              <span className="w-12 shrink-0 tabular-nums text-muted">
                {r.finishedAt ? r.finishedAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : ""}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-ink">{r.kind === "checkpoint" ? "Checkpoint" : (r.target ?? "Session")}</span>
                {r.line && <span className="mt-0.5 line-clamp-2 block text-muted">{r.line}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
