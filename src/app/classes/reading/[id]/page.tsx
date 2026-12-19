import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ClassReading } from "@/components/classroom/class-reading";
import { getDb } from "@/db/client";
import { getStudentAssignment, SUBMIT_GRACE_MS } from "@/db/classes";
import { LocalTime } from "@/components/shell/local-time";
import { startHomeworkAction } from "../../actions";
import { getReadablePassage } from "@/db/uploads";
import { requireStudentId } from "@/lib/auth/session";
import { toPublicPassage } from "@/lib/practice/public";

export const metadata: Metadata = { title: "Class reading" };

function Notice({ title, text }: { title: string; text: string }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-12 text-center">
      <h1 className="display text-4xl sm:text-5xl text-ink">{title}</h1>
      <p className="mt-2 text-muted">{text}</p>
      <Link href="/classes" className="mt-6 inline-block text-accent hover:underline">
        Back to my classes
      </Link>
    </div>
  );
}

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
  if (a.submitted)
    return <Notice title="Submitted" text="Your answers are with your teacher. Wrong answers are in My mistakes, ready to retry." />;
  const now = new Date().getTime();
  if (a.kind === "homework") {
    // Homework (feature 31): the timer starts only when the student presses Start.
    if (a.myStartedAt === null) {
      if (a.status === "closed" || now >= a.dueAt!) return <Notice title="This homework is closed" text="The due time has passed." />;
      const minutes = Math.round(a.timeLimitMs / 60_000);
      const capped = a.dueAt! - now < a.timeLimitMs;
      return (
        <div className="mx-auto max-w-xl px-4 py-12" data-testid="homework-start">
          <p className="text-sm font-medium text-accent">{a.className} · homework</p>
          <h1 className="display mt-1 text-4xl sm:text-5xl text-ink">{a.title}</h1>
          <ul className="mt-4 space-y-1 text-muted">
            <li>
              Due <strong className="text-ink"><LocalTime t={a.dueAt!} /></strong>
            </li>
            <li>
              You get <strong className="text-ink">{minutes} minutes</strong> from the moment you press Start
              {capped && ", but no later than the due time"}. It submits by itself when time is up.
            </li>
            <li>Your teacher sees your answers and when you leave this page. The AI tutor opens after you submit.</li>
          </ul>
          <form action={startHomeworkAction} className="mt-8">
            <input type="hidden" name="assignmentId" value={a.id} />
            <button type="submit" className="inline-flex h-12 items-center rounded-xl bg-accent px-6 font-medium text-surface hover:bg-accent-strong">
              Start now
            </button>
          </form>
        </div>
      );
    }
    if (now > a.deadline! + SUBMIT_GRACE_MS) return <Notice title="Time is up" text="Your time for this homework ran out before it was submitted." />;
  } else if (a.status === "closed") {
    return <Notice title="This reading is closed" text="Your teacher has ended this reading." />;
  }
  const passage = await getReadablePassage(db, a.slug, userId);
  if (!passage) notFound();
  // Public view only: no answers or evidence before submitting.
  return (
    <ClassReading
      assignmentId={a.id}
      className={a.className}
      kind={a.kind}
      // Homework: the student's own start, and their time capped at the due time.
      startedAt={a.kind === "homework" ? a.myStartedAt! : a.startedAt}
      timeLimitMs={a.kind === "homework" ? a.deadline! - a.myStartedAt! : a.timeLimitMs}
      passage={toPublicPassage(passage)}
    />
  );
}
