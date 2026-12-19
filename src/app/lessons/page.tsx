import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { getLessonProgress, typeMastery } from "@/db/lessons";
import { CORE_LESSONS, LESSONS, typeSlug } from "@/lib/lessons/content";
import { mixedUnlocked, type LessonProgress } from "@/lib/lessons/progress";
import { requireStudentId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Lessons" };

export default function LessonsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="display text-4xl sm:text-5xl text-ink">Question-type lessons</h1>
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
  const progress = await getLessonProgress(db, (await requireStudentId()));
  const mastery = await typeMastery(db, (await requireStudentId()));
  const unlocked = mixedUnlocked(progress);
  const corePassed = CORE_LESSONS.filter((t) => progress.find((p) => p.type === t)?.stage === "passed").length;

  return (
    <>
      <section
        className={`mt-8 border-y border-line py-5 ${unlocked ? "bg-accent-soft px-4" : ""}`}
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

      {/* One ink-ruled list: core lessons first, each row with its stage and mastery. */}
      <ol className="mt-10 border-t-2 border-ink">
        {progress.map((p, i) => {
          const core = CORE_LESSONS.includes(p.type);
          const m = mastery.get(p.type);
          return (
            <li key={p.type} className="border-b border-line">
              <Link
                href={`/lessons/${typeSlug(p.type)}`}
                className="group grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-4 hover:bg-accent-soft sm:grid-cols-[3rem_minmax(0,1.4fr)_minmax(0,1fr)_7.5rem] sm:px-2"
                data-testid={`lesson-${p.type}`}
              >
                <span className="display text-2xl tabular-nums text-muted group-hover:text-ink">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block text-[17px] font-semibold text-ink">
                    {LESSONS[p.type].title}
                    {core && <span className="ml-2 text-xs font-medium text-muted">core</span>}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted">{LESSONS[p.type].tests}</span>
                </span>
                <span className="col-span-3 col-start-2 sm:col-span-1 sm:col-start-auto">
                  {m !== undefined ? (
                    <span className="flex items-center gap-3">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                        <span className={`block h-full rounded-full ${m >= 0.8 ? "bg-success" : "bg-ink"}`} style={{ width: `${m * 100}%` }} />
                      </span>
                      <span className="w-10 text-right text-sm tabular-nums text-ink">{Math.round(m * 100)}%</span>
                    </span>
                  ) : (
                    <span className="text-sm text-muted">No answers yet</span>
                  )}
                </span>
                <span
                  className={`col-start-3 row-start-1 text-right text-sm font-medium sm:col-start-auto sm:row-start-auto ${
                    p.stage === "passed" ? "text-success" : p.stage === "example" ? "text-muted" : "text-ink underline decoration-highlight decoration-[5px] underline-offset-4"
                  }`}
                >
                  {STAGE_LABEL[p.stage]}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </>
  );
}
