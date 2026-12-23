import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { listTeacherClasses, weeklySummary } from "@/db/classes";
import { LocalTime } from "@/components/shell/local-time";
import { requireTeacher } from "@/lib/auth/session";
import { createClassAction } from "./actions";

export const metadata: Metadata = { title: "My classes (teacher)" };

export default function TeachPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="display text-4xl sm:text-5xl text-ink">My classes</h1>
      <p className="mt-2 text-muted">
        Create a class, give students its code, start a reading in class or set homework. Open a class for this
        week&apos;s summary and each student&apos;s real strengths and weaknesses.
      </p>
      <Suspense fallback={<div className="mt-8 h-40 animate-pulse rounded-xl bg-surface-2" />}>
        <Classes />
      </Suspense>
    </div>
  );
}

async function Classes() {
  await connection();
  const teacher = await requireTeacher();
  const db = getDb();
  const classes = await listTeacherClasses(db, teacher.id);
  // Who needs attention this week (no practice, missed homework), per class.
  const weeks = await Promise.all(classes.map((c) => weeklySummary(db, teacher.id, c.id)));
  const attention = new Map(classes.map((c, i) => [c.id, weeks[i]?.rows.filter((r) => r.flags.length > 0).length ?? 0]));
  return (
    <>
      <form action={createClassAction} className="mt-8 flex flex-wrap items-end gap-2 rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-label="Create a class">
        <label className="text-sm font-medium text-ink">
          New class name
          <input
            name="name"
            required
            maxLength={80}
            pattern=".*\S.*"
            title="Give the class a name"
            placeholder="e.g. IELTS Prep B2 – Monday"
            className="mt-1 block w-72 rounded-lg border border-line bg-surface px-3 py-2 text-ink focus:border-accent focus:outline-none"
          />
        </label>
        <button type="submit" className="rounded-lg bg-accent px-4 py-2 font-medium text-surface hover:bg-accent-strong">
          Create class
        </button>
      </form>

      {classes.length === 0 ? (
        <p className="mt-8 text-sm text-muted">No classes yet.</p>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2" data-testid="teacher-classes">
          {classes.map((c) => (
            <li key={c.id}>
              <Link href={`/teach/classes/${c.id}`} className="block rounded-2xl border border-line bg-surface p-5 sm:p-6 transition hover:border-accent">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold text-ink">{c.name}</h2>
                  {c.openAssignmentId && (
                    <span className="text-sm font-medium text-accent-strong">Reading live</span>
                  )}
                </div>
                <p className="mt-2 text-sm text-muted">
                  {c.students} student{c.students === 1 ? "" : "s"} · code <span className="font-mono tracking-widest text-ink">{c.code}</span>
                </p>
                <ul className="mt-3 space-y-1 text-sm" data-testid="class-card-status">
                  <li className={c.openHomework > 0 ? "text-ink" : "text-muted"}>
                    {c.openHomework === 0 ? (
                      "No open homework"
                    ) : (
                      <>
                        {c.openHomework} open homework · next due <LocalTime t={c.nextDueAt!} />
                      </>
                    )}
                  </li>
                  {c.students > 0 && (
                    <li className={attention.get(c.id)! > 0 ? "font-medium text-warn-ink" : "text-muted"}>
                      {attention.get(c.id)! > 0
                        ? `This week: ${attention.get(c.id)} student${attention.get(c.id) === 1 ? "" : "s"} need${attention.get(c.id) === 1 ? "s" : ""} attention`
                        : "This week: everyone practised"}
                    </li>
                  )}
                </ul>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
