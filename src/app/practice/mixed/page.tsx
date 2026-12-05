import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { MixedSession } from "@/components/lessons/mixed-session";
import { getDb } from "@/db/client";
import { getLessonProgress, groupMaterial, groupRefs, typeMastery } from "@/db/lessons";
import { CORE_LESSONS, LESSONS } from "@/lib/lessons/content";
import { mixedUnlocked, planMixedRounds } from "@/lib/lessons/progress";
import { requireUserId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Mixed practice" };

const ROUNDS = 4;

/** A new random plan on every visit (runs at request time, after connection()). */
const sessionSeed = () => Math.floor(Math.random() * 2 ** 31);

export default function MixedPracticePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link href="/lessons" className="text-sm text-muted hover:text-accent">
        ← Lessons
      </Link>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink">Mixed practice</h1>
      <p className="mt-1 mb-6 text-muted">Different question types in a row, as in the real test.</p>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-surface-2" />}>
        <MixedContent />
      </Suspense>
    </div>
  );
}

async function MixedContent() {
  await connection();
  const db = getDb();
  const progress = await getLessonProgress(db, (await requireUserId()));
  if (!mixedUnlocked(progress)) {
    const missing = CORE_LESSONS.filter((t) => progress.find((p) => p.type === t)?.stage !== "passed");
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8" data-testid="mixed-locked">
        <p className="font-semibold text-ink">🔒 Mixed practice is locked</p>
        <p className="mt-1 text-sm text-muted">Pass these core lessons first:</p>
        <ul className="mt-2 list-disc pl-5 text-sm text-ink">
          {missing.map((t) => (
            <li key={t}>{LESSONS[t].title}</li>
          ))}
        </ul>
      </div>
    );
  }

  const passed = progress.filter((p) => p.stage === "passed").map((p) => p.type);
  const plan = planMixedRounds(await groupRefs(db), passed, await typeMastery(db, (await requireUserId())), ROUNDS, sessionSeed());
  const rounds = (await Promise.all(plan.map((ref) => groupMaterial(db, ref)))).filter((m) => m !== null);
  return <MixedSession rounds={rounds} />;
}
