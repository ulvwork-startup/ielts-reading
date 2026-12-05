import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { getLessonProgress, typeMastery } from "@/db/lessons";
import { CORE_LESSONS, LESSONS, typeSlug } from "@/lib/lessons/content";
import { mixedUnlocked, type LessonProgress } from "@/lib/lessons/progress";
import { requireUserId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Lessons" };

export default function LessonsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">Question-type lessons</h1>
      <p className="mt-1 max-w-2xl text-muted">
        One lesson per IELTS question type: study a worked example, practise with hints, then pass on your own (80%).
        Pass the six core lessons to unlock mixed practice.
      </p>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-xl bg-surface-2" />}>
        <LessonGrid />
      </Suspense>
    </div>
  );
}

const STAGE_LABEL: Record<LessonProgress["stage"], string> = {
  example: "Not started",
  guided: "Guided practice",
  independent: "Independent practice",
  passed: "Passed",
};

async function LessonGrid() {
  await connection();
  const db = getDb();
  const progress = await getLessonProgress(db, (await requireUserId()));
  const mastery = await typeMastery(db, (await requireUserId()));
  const unlocked = mixedUnlocked(progress);
  const corePassed = CORE_LESSONS.filter((t) => progress.find((p) => p.type === t)?.stage === "passed").length;

  return (
    <>
      <section
        className={`mt-6 rounded-xl border p-5 ${unlocked ? "border-accent bg-accent-soft/50" : "border-line bg-surface"}`}
        data-testid="mixed-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-ink">Mixed practice {unlocked ? "" : "🔒"}</h2>
            <p className="text-sm text-muted">
              {unlocked
                ? "Question types come mixed, as in the real test, so you practise choosing the right strategy. Weaker types appear more often."
                : `Pass the six core lessons to unlock (${corePassed}/${CORE_LESSONS.length} passed).`}
            </p>
          </div>
          {unlocked && (
            <Link href="/practice/mixed" className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong">
              Start mixed practice
            </Link>
          )}
        </div>
      </section>

      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {progress.map((p, i) => {
          const core = CORE_LESSONS.includes(p.type);
          const m = mastery.get(p.type);
          return (
            <li key={p.type}>
              <Link
                href={`/lessons/${typeSlug(p.type)}`}
                className="flex h-full flex-col rounded-2xl border border-line bg-surface p-5 sm:p-6 transition hover:border-accent"
                data-testid={`lesson-${p.type}`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">
                    Lesson {i + 1}
                    {core ? " · core" : ""}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-medium ${
                      p.stage === "passed" ? "bg-success/15 text-success" : p.stage === "example" ? "bg-surface-2 text-muted" : "bg-accent-soft text-accent-strong"
                    }`}
                  >
                    {STAGE_LABEL[p.stage]}
                  </span>
                </div>
                <h3 className="mt-2 font-semibold text-ink">{LESSONS[p.type].title}</h3>
                <p className="mt-1 flex-1 text-sm text-muted">{LESSONS[p.type].tests}</p>
                {m !== undefined && (
                  <div className="mt-3">
                    <div className="flex justify-between text-xs text-muted">
                      <span>Mastery</span>
                      <span>{Math.round(m * 100)}%</span>
                    </div>
                    <div className="mt-0.5 h-1.5 rounded bg-surface-2">
                      <div className="h-1.5 rounded bg-accent" style={{ width: `${m * 100}%` }} />
                    </div>
                  </div>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
