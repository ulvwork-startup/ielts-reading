import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BandScale } from "@/components/shell/band-scale";
import { getDb } from "@/db/client";
import { sessionHistory } from "@/db/coach";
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
    <div className="mx-auto grid max-w-6xl gap-10 px-4 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[1.1fr_1fr]" aria-busy>
      <div className="space-y-4">
        <div className="h-4 w-40 rounded bg-surface-2" />
        <div className="h-12 w-4/5 rounded-lg bg-surface-2" />
        <div className="h-14 w-64 rounded-xl bg-surface-2" />
      </div>
      <div className="h-64 rounded-2xl bg-surface-2" />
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
        <h1 className="rise mt-2 text-4xl font-semibold tracking-tight text-ink sm:text-5xl" style={{ ["--i" as string]: 1 }}>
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
  const [level, pending, due, last, plan] = await Promise.all([
    getLevel(db, user.id),
    pendingAssignments(db, user.id),
    dueCount(db, user.id),
    sessionHistory(db, user.id, 1),
    currentPlan(db, user.id, now),
  ]);
  const lastLine = last[0]?.summary?.session?.lines[0] ?? last[0]?.summary?.checkpoint?.trend;

  return (
    <Page>
    <div className="grid items-start gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
      <section>
        <p className="rise text-sm text-muted">{date}</p>
        <h1 className="rise mt-2 text-4xl font-semibold leading-[1.1] tracking-tight text-ink sm:text-5xl" style={{ ["--i" as string]: 1 }}>
          {level === null ? `Welcome, ${first}. Let's find your level.` : `${greeting(now)}, ${first}.`}
        </h1>
        <p className="rise mt-4 max-w-lg text-lg text-muted" style={{ ["--i" as string]: 2 }}>
          {level === null
            ? "Fifteen minutes, adapting to your answers. Then every day has one clear focus."
            : "One focus today, chosen from your own answers, taught from your own mistakes."}
        </p>

        {pending[0] && (
          <div
            className="rise mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-accent/40 bg-accent-soft p-4 pl-5"
            style={{ ["--i" as string]: 3 }}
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
        )}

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
          <p className="mt-3 text-sm text-muted">
            {level === null
              ? "First, a 15-minute placement test finds your level."
              : `Band ${level.toFixed(1)} · about 20–25 minutes, one focus, a measured result.`}
          </p>
        </form>
      </section>

      {level === null ? (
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
      ) : (
        <section className="rise rounded-2xl border border-line bg-surface" style={{ ["--i" as string]: 4 }} aria-label="Where you are">
          <div className="px-5 pb-4 pt-5 sm:px-6">
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold text-ink">Where you are</h2>
              <Link href="/path" className="text-sm font-medium text-accent hover:text-accent-strong">
                My path
              </Link>
            </div>
            <div className="mt-4">
              <BandScale level={level} goal={plan?.settings.targetBand ?? null} />
            </div>
          </div>
          <ul className="border-t border-line">
            <HomeRow href="/words" title={due > 0 ? `${due} word${due === 1 ? "" : "s"} to review` : "No words due"} text="Spaced review, each word in its own sentence." />
            {lastLine && <HomeRow href="/progress" title="Last session" text={lastLine} />}
            <HomeRow href="/practice" title="Free practice" text="Lessons, passages, speed and the mock test." />
          </ul>
        </section>
      )}
    </div>
    </Page>
  );
}

function HomeRow({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <li className="border-b border-line last:border-b-0">
      <Link href={href} className="group flex items-center gap-4 px-5 py-4 hover:bg-surface-2 sm:px-6 [li:last-child_&]:rounded-b-2xl">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-ink">{title}</p>
          <p className="mt-0.5 line-clamp-2 text-sm text-muted">{text}</p>
        </div>
        <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" className="shrink-0 text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-ink">
          <path d="M8 5l5 5-5 5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Link>
    </li>
  );
}
