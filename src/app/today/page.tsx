import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CoachSession } from "@/components/coach/coach-session";
import { getDb } from "@/db/client";
import { currentSession, sessionView } from "@/db/coach";
import { getLevel } from "@/db/progress";
import { startTodayAction } from "./actions";
import { requireStudentId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return (
    <div className="py-8">
      <Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse rounded-xl bg-surface-2 px-4" />}>
        <Today />
      </Suspense>
    </div>
  );
}

async function Today() {
  await connection();
  const db = getDb();
  if ((await getLevel(db, (await requireStudentId()))) === null) redirect("/placement");
  const row = await currentSession(db, (await requireStudentId()));
  if (row) return <CoachSession key={row.id} initial={await sessionView(db, (await requireStudentId()), row)} />;
  return (
    <section className="mx-auto max-w-3xl px-4" data-testid="today-start">
      <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <h1 className="display text-4xl sm:text-5xl text-ink">Today&apos;s session</h1>
        <p className="mt-2 text-ink">
          The coach looks at your answers, picks the one thing that will help most today, teaches it from your own mistakes, and then
          measures whether it worked.
        </p>
        <form action={startTodayAction} className="mt-5">
          <button type="submit" className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-surface hover:bg-accent-strong">
            Start today&apos;s session
          </button>
        </form>
      </div>
    </section>
  );
}
