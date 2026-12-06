import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { StudentHome } from "@/components/home/student-home";
import { getDb } from "@/db/client";
import { checkpointsOf, sessionHistory, todayPreview } from "@/db/coach";
import { mistakeCounts } from "@/db/practice";
import { currentPlan } from "@/db/dashboard";
import { getLevel } from "@/db/progress";
import { dueCount } from "@/db/vocab";
import { startTodayAction } from "./today/actions";
import { pendingAssignments } from "@/db/classes";
import { currentUser } from "@/lib/auth/session";
import { Landing } from "@/components/landing/landing";
import { passages } from "@/db/schema";
import { eq } from "drizzle-orm";

const STEPS = [
  { title: "Find your level", text: "A short adaptive test places you on the band path that fits you." },
  { title: "One focus a day", text: "The coach picks your weakest point and teaches it from your own mistakes." },
  { title: "Measured progress", text: "A weekly timed checkpoint shows whether your practice is working." },
];

/** Signed out: the public landing page. Signed in: the learner's (or teacher's) home. */
export default function Home() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}

function Page({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 sm:pt-16">{children}</div>;
}

function HomeSkeleton() {
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[1.15fr_1fr] lg:gap-10" aria-busy aria-label="Loading">
      <div className="space-y-4">
        <div className="h-4 w-40 animate-pulse rounded bg-surface-2" />
        <div className="h-12 w-4/5 animate-pulse rounded-lg bg-surface-2" />
        <div className="mt-8 h-[26rem] animate-pulse rounded-2xl border border-line bg-surface" />
      </div>
      <div className="space-y-6">
        <div className="h-48 animate-pulse rounded-2xl border border-line bg-surface" />
        <div className="h-80 animate-pulse rounded-2xl border border-line bg-surface" />
      </div>
    </div>
  );
}

function greeting(now: Date) {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

async function HomeContent() {
  await connection();
  const user = await currentUser();
  if (!user) return <Landing passages={await getDb().$count(passages, eq(passages.status, "approved"))} />;
  const now = new Date();
  const first = user.name.split(" ")[0];
  const date = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

  if (user.role === "teacher")
    return (
      <Page>
      <section className="max-w-2xl">
        <p className="rise text-sm text-muted">{date}</p>
        <h1 className="display rise mt-2 text-4xl text-ink sm:text-5xl" style={{ ["--i" as string]: 1 }}>
          {greeting(now)}, {first}.
        </h1>
        <p className="rise mt-4 max-w-xl text-lg text-muted" style={{ ["--i" as string]: 2 }}>
          Start a reading in class, watch it live and see each student&apos;s weak points.
        </p>
        <div className="rise mt-8" style={{ ["--i" as string]: 3 }}>
          <Link href="/teach" className="inline-flex h-12 items-center rounded-xl bg-accent px-6 font-medium text-surface hover:bg-accent-strong">
            Go to my classes
          </Link>
        </div>
      </section>
      </Page>
    );

  const db = getDb();
  const [level, pending, due, recent, plan, preview, mistakes, checkpoints] = await Promise.all([
    getLevel(db, user.id),
    pendingAssignments(db, user.id),
    dueCount(db, user.id),
    sessionHistory(db, user.id, 3),
    currentPlan(db, user.id, now),
    todayPreview(db, user.id, now),
    mistakeCounts(db, user.id, now),
    checkpointsOf(db, user.id),
  ]);

  const banner = pending[0] && (
    <div
      className="rise mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-accent/40 bg-accent-soft p-4 pl-5"
      style={{ ["--i" as string]: 2 }}
      data-testid="class-reading-banner"
    >
      <p className="flex items-center gap-3 text-sm text-ink">
        <span aria-hidden className="live-dot h-2 w-2 shrink-0 rounded-full bg-accent" />
        <span>
          <strong className="font-semibold">{pending[0].className}</strong>: your teacher started “{pending[0].title}”.
        </span>
      </p>
      <Link
        href={`/classes/reading/${pending[0].id}`}
        className="inline-flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-surface hover:bg-accent-strong"
      >
        Start reading
      </Link>
    </div>
  );

  if (level !== null)
    return (
      <Page>
        <StudentHome
          first={first}
          date={date}
          greeting={greeting(now)}
          level={level}
          goal={plan?.settings.targetBand ?? null}
          preview={preview}
          wordsDue={due}
          mistakes={mistakes}
          checkpoints={checkpoints}
          recent={recent.map((r) => ({
            id: r.id,
            kind: r.kind,
            target: r.target,
            // The summary line starts with the target or "Checkpoint:", which the row already shows as its title.
            line: (r.summary?.session?.lines[0] ?? r.summary?.checkpoint?.trend ?? "").replace(/^[^:]{2,40}:\s*/, "") || null,
            finishedAt: r.finishedAt,
          }))}
          now={now.getTime()}
          startAction={startTodayAction}
          classBanner={banner}
        />
      </Page>
    );

  // No level yet: welcome, the placement button and how it works.
  return (
    <Page>
    <div className="grid items-start gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
      <section>
        <p className="rise text-sm text-muted">{date}</p>
        <h1 className="display rise mt-2 text-4xl text-ink sm:text-5xl" style={{ ["--i" as string]: 1 }}>
          Welcome, {first}. Let&apos;s find your level.
        </h1>
        <p className="rise mt-4 max-w-lg text-lg text-muted" style={{ ["--i" as string]: 2 }}>
          Fifteen minutes, adapting to your answers. Then every day has one clear focus.
        </p>
        {banner}
        <form action={startTodayAction} className="rise mt-8" style={{ ["--i" as string]: 3 }} data-testid="home-start">
          <button
            type="submit"
            className="group inline-flex h-14 items-center gap-3 rounded-xl bg-accent pl-6 pr-5 text-base font-medium text-surface hover:bg-accent-strong"
          >
            Start today&apos;s session
            <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" className="transition-transform duration-200 group-hover:translate-x-0.5">
              <path d="M4 10h11M11 5.5 15.5 10 11 14.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <p className="mt-3 text-sm text-muted">First, a 15-minute placement test finds your level.</p>
        </form>
      </section>

      <ol className="rise rounded-2xl border border-line bg-surface p-2" style={{ ["--i" as string]: 4 }} aria-label="How it works">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-4 rounded-xl p-4">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-semibold tabular-nums text-ink">
              {i + 1}
            </span>
            <div>
              <h2 className="font-semibold text-ink">{s.title}</h2>
              <p className="mt-0.5 text-sm text-muted">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
    </Page>
  );
}
