import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PassageList, PassageListSkeleton } from "@/components/passage-list";
import { getDb } from "@/db/client";
import { getLevel } from "@/db/progress";
import { startTodayAction } from "./today/actions";
import { pendingAssignments } from "@/db/classes";
import { requireUser } from "@/lib/auth/session";

const STEPS = [
  { title: "Find your level", text: "A short adaptive test places you on the path that fits you.", href: "/placement" },
  { title: "One focus a day", text: "The coach picks your weakest point and teaches it from your own mistakes.", href: "/today" },
  { title: "Measured progress", text: "A weekly timed checkpoint shows whether your practice is working.", href: "/progress" },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <section className="max-w-2xl">
        <p className="text-sm font-medium text-accent">IELTS Academic Reading</p>
        <h1 className="mt-2 font-reading text-4xl font-semibold leading-tight tracking-tight text-ink sm:text-5xl">
          Train your reading step by step, all the way to Band 9.
        </h1>
        <p className="mt-4 text-lg text-muted">
          Practice built on what learning research shows works: retrieval practice, spaced review and feedback that
          explains why.
        </p>
        <Suspense fallback={<div className="mt-6 h-10 w-64 rounded-lg bg-surface-2" />}>
          <HomeActions />
        </Suspense>
      </section>

      <ol className="mt-12 grid gap-4 sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <Link href={s.href} className="block h-full rounded-xl border border-line bg-surface p-5 transition hover:border-accent">
              <span className="text-xs font-semibold text-accent">Step {i + 1}</span>
              <h2 className="mt-1 font-semibold text-ink">{s.title}</h2>
              <p className="mt-1 text-sm text-muted">{s.text}</p>
            </Link>
          </li>
        ))}
      </ol>

      <section className="mt-14">
        <h2 className="mb-4 text-lg font-semibold text-ink">Passages</h2>
        <Suspense fallback={<PassageListSkeleton />}>
          <PassageList />
        </Suspense>
      </section>
    </div>
  );
}

async function HomeActions() {
  await connection();
  const user = await requireUser();
  if (user.role === "teacher")
    return (
      <div className="mt-6">
        <Link
          href="/teach"
          className="inline-flex rounded-lg bg-accent px-6 py-3 text-base font-medium text-surface hover:bg-accent-strong"
        >
          Go to my classes
        </Link>
        <p className="mt-2 text-sm text-muted">Start a reading in class, watch it live and see each student&apos;s weak points.</p>
      </div>
    );
  const db = getDb();
  const [level, pending] = await Promise.all([getLevel(db, user.id), pendingAssignments(db, user.id)]);
  return (
    <>
      {pending[0] && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent bg-accent-soft p-4" data-testid="class-reading-banner">
          <p className="text-sm text-ink">
            <strong>{pending[0].className}</strong>: your teacher started “{pending[0].title}”.
          </p>
          <Link href={`/classes/reading/${pending[0].id}`} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong">
            Start reading
          </Link>
        </div>
      )}
    <form action={startTodayAction} className="mt-6" data-testid="home-start">
      <button
        type="submit"
        className="inline-flex rounded-lg bg-accent px-6 py-3 text-base font-medium text-surface hover:bg-accent-strong"
      >
        Start today&apos;s session
      </button>
      <p className="mt-2 text-sm text-muted">
        {level === null
          ? "First, a 15-minute placement test finds your level."
          : `Band ${level.toFixed(1)} · about 20–25 minutes, one focus, a measured result.`}
      </p>
    </form>
    </>
  );
}
