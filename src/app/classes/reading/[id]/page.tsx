import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ClassReading } from "@/components/classroom/class-reading";
import { getDb } from "@/db/client";
import { getStudentAssignment } from "@/db/classes";
import { getReadablePassage } from "@/db/uploads";
import { requireStudentId } from "@/lib/auth/session";
import { toPublicPassage } from "@/lib/practice/public";

export const metadata: Metadata = { title: "Class reading" };

export default function ClassReadingPage(props: PageProps<"/classes/reading/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto mt-8 h-[70vh] max-w-6xl animate-pulse rounded-xl bg-surface-2" />}>
      <Reading params={props.params} />
    </Suspense>
  );
}

async function Reading({ params }: { params: PageProps<"/classes/reading/[id]">["params"] }) {
  await connection();
  const id = Number((await params).id);
  const userId = await requireStudentId();
  const db = getDb();
  // Only members of the class get the assignment; everyone else sees "not found".
  const a = Number.isInteger(id) ? await getStudentAssignment(db, userId, id) : null;
  if (!a) notFound();
  if (a.submitted || a.status === "closed")
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <h1 className="display text-4xl sm:text-5xl text-ink">{a.submitted ? "Submitted" : "This reading is closed"}</h1>
        <p className="mt-2 text-muted">
          {a.submitted
            ? "Your answers are with your teacher. Wrong answers are in My mistakes, ready to retry."
            : "Your teacher has ended this reading."}
        </p>
        <Link href="/classes" className="mt-6 inline-block text-accent hover:underline">
          Back to my classes
        </Link>
      </div>
    );
  const passage = await getReadablePassage(db, a.slug, userId);
  if (!passage) notFound();
  // Public view only: no answers or evidence before submitting.
  return (
    <ClassReading
      assignmentId={a.id}
      className={a.className}
      startedAt={a.startedAt}
      timeLimitMs={a.timeLimitMs}
      passage={toPublicPassage(passage)}
    />
  );
}
