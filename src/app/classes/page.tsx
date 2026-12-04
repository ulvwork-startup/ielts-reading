import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { JoinClassForm } from "@/components/classroom/join-class-form";
import { getDb } from "@/db/client";
import { listStudentClasses, pendingAssignments } from "@/db/classes";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "My classes" };

export default function ClassesPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-reading text-3xl font-semibold text-ink">My classes</h1>
      <p className="mt-2 text-muted">Join your teacher&apos;s class with the code they give you. Readings they start appear here.</p>
      <Suspense fallback={<div className="mt-8 h-40 animate-pulse rounded-xl bg-surface-2" />}>
        <Classes />
      </Suspense>
    </div>
  );
}

async function Classes() {
  await connection();
  const user = await requireUser();
  if (user.role === "teacher")
    return (
      <p className="mt-8 rounded-lg bg-surface-2 px-4 py-3 text-sm text-muted">
        This is the student page. Your classes are under{" "}
        <Link href="/teach" className="text-accent hover:underline">
          Teach
        </Link>
        .
      </p>
    );
  const db = getDb();
  const [classes, pending] = await Promise.all([listStudentClasses(db, user.id), pendingAssignments(db, user.id)]);
  return (
    <>
      {pending.length > 0 && (
        <section className="mt-8 space-y-3" aria-label="Readings to do now">
          {pending.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent bg-accent-soft p-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-accent-strong">{a.className} · reading now</p>
                <p className="mt-1 font-semibold text-ink">{a.title}</p>
              </div>
              <Link
                href={`/classes/reading/${a.id}`}
                className="rounded-lg bg-accent px-4 py-2 font-medium text-surface hover:bg-accent-strong"
              >
                Start reading
              </Link>
            </div>
          ))}
        </section>
      )}
      <section className="mt-8 rounded-xl border border-line bg-surface p-5">
        <JoinClassForm />
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-semibold text-ink">Classes</h2>
        {classes.length === 0 ? (
          <p className="mt-2 text-sm text-muted">You haven&apos;t joined a class yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface" data-testid="student-classes">
            {classes.map((c) => (
              <li key={c.id} className="flex justify-between px-4 py-3 text-sm">
                <span className="font-medium text-ink">{c.name}</span>
                <span className="text-muted">Teacher: {c.teacher}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
