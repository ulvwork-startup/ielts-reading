import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { JoinClassForm } from "@/components/classroom/join-class-form";
import { getDb } from "@/db/client";
import { listStudentClasses, pendingAssignments, studentClassResults } from "@/db/classes";
import { LocalTime } from "@/components/shell/local-time";
import { Avatar } from "@/components/profile/avatar";
import { classPeople } from "@/db/profiles";
import { requireStudent } from "@/lib/auth/session";

export const metadata: Metadata = { title: "My classes" };

export default function ClassesPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="display text-4xl sm:text-5xl text-ink">My classes</h1>
      <p className="mt-2 text-muted">Join your teacher&apos;s class with the code they give you. Readings they start and homework they set appear here.</p>
      <Suspense fallback={<div className="mt-8 h-40 animate-pulse rounded-xl bg-surface-2" />}>
        <Classes />
      </Suspense>
    </div>
  );
}

async function Classes() {
  await connection();
  const user = await requireStudent();
  const db = getDb();
  const [classes, pending, results, people] = await Promise.all([
    listStudentClasses(db, user.id),
    pendingAssignments(db, user.id),
    studentClassResults(db, user.id),
    // Teacher and classmates: names and photos only (feature 36).
    classPeople(db, user.id),
  ]);
  const peopleOf = new Map(people.map((p) => [p.classId, p]));
  const done = results.filter((r) => r.myPct !== null || r.state === "missed");
  return (
    <>
      {pending.length > 0 && (
        <section className="mt-8 space-y-3" aria-label="Readings to do now">
          {pending.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent bg-accent-soft p-4"
              data-testid={a.kind === "homework" ? "pending-homework" : "pending-reading"}
            >
              <div>
                <p className="text-sm font-medium text-accent-strong">
                  {a.className} · {a.kind === "homework" ? "homework" : "reading now"}
                </p>
                <p className="mt-1 font-semibold text-ink">{a.title}</p>
                {a.kind === "homework" && (
                  <p className="mt-0.5 text-sm text-muted">
                    Due <LocalTime t={a.dueAt!} /> · {Math.round(a.timeLimitMs / 60_000)} minutes once you start
                  </p>
                )}
              </div>
              <Link
                href={`/classes/reading/${a.id}`}
                className="rounded-lg bg-accent px-4 py-2 font-medium text-surface hover:bg-accent-strong"
              >
                {a.kind === "homework" ? (a.myStartedAt ? "Continue homework" : "Open homework") : "Start reading"}
              </Link>
            </div>
          ))}
        </section>
      )}
      {done.length > 0 && (
        <section className="mt-8" aria-label="My class results">
          <h2 className="text-lg font-semibold text-ink">My results</h2>
          <p className="mt-1 text-sm text-muted">
            Your score next to the class average. Nobody else&apos;s name or score is shown; the average appears once at
            least 3 students have submitted.
          </p>
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface" data-testid="class-results">
            {done.map((r) => (
              <li key={r.assignmentId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-ink">{r.title}</p>
                  <p className="text-xs text-muted">
                    {r.className} · {r.kind === "homework" ? "homework" : "class reading"} · <LocalTime t={r.at} withWeekday={false} />
                  </p>
                </div>
                <div className="flex items-center gap-4 tabular-nums">
                  <span className={r.myPct === null ? "text-danger" : "font-semibold text-ink"}>
                    {r.myPct === null ? "Missed" : `You: ${r.myPct}%`}
                  </span>
                  <span className="text-muted" data-testid="class-average">
                    {r.classAvgPct === null ? "Class average after 3 submissions" : `Class: ${r.classAvgPct}%`}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="mt-8 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <JoinClassForm />
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-semibold text-ink">Classes</h2>
        {classes.length === 0 ? (
          <p className="mt-2 text-sm text-muted">You haven&apos;t joined a class yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface" data-testid="student-classes">
            {classes.map((c) => {
              const p = peopleOf.get(c.id);
              return (
                <li key={c.id} className="px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-ink">{c.name}</span>
                    {p ? (
                      <Link href={`/profile/${p.teacher.id}`} className="flex items-center gap-2 text-muted hover:text-accent">
                        <Avatar name={p.teacher.name} image={p.teacher.image} size={24} />
                        Teacher: {p.teacher.name}
                      </Link>
                    ) : (
                      <span className="text-muted">Teacher: {c.teacher}</span>
                    )}
                  </div>
                  {p && p.classmates.length > 0 && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-muted hover:text-ink">
                        {p.classmates.length} classmate{p.classmates.length === 1 ? "" : "s"}
                      </summary>
                      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2" data-testid="classmates">
                        {p.classmates.map((m) => (
                          <li key={m.id}>
                            <Link href={`/profile/${m.id}`} className="flex items-center gap-2 text-ink hover:text-accent">
                              <Avatar name={m.name} image={m.image} size={24} />
                              {m.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
