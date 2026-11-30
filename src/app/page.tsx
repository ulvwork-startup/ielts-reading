import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PassageList, PassageListSkeleton } from "@/components/passage-list";
import { getDb } from "@/db/client";
import { LOCAL_USER_ID } from "@/db/practice";
import { getLevel } from "@/db/progress";

const STEPS = [
  { title: "Find your level", text: "A short adaptive test places you on the path that fits you.", href: "/placement" },
  { title: "Practise with feedback", text: "Every answer shows the sentence in the text that proves it.", href: "/lessons" },
  { title: "Move up when ready", text: "You unlock the next level once you have truly mastered this one.", href: "/path" },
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
  const level = await getLevel(getDb(), LOCAL_USER_ID);
  const primary = "inline-flex rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-surface hover:bg-accent-strong";
  const secondary = "inline-flex rounded-lg border border-line px-5 py-2.5 text-sm font-medium text-ink hover:border-accent";
  return (
    <div className="mt-6 flex flex-wrap gap-3">
      {level === null ? (
        <Link href="/placement" className={primary}>
          Find your level (15 min)
        </Link>
      ) : (
        <Link href="/path" className={primary}>
          Continue at Band {level.toFixed(1)}
        </Link>
      )}
      <Link href="/passages" className={secondary}>
        Browse passages
      </Link>
    </div>
  );
}
