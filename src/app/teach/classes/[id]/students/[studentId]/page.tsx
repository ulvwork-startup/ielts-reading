import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { MasteryBar, SKILL_LABELS } from "@/components/progress/progress-parts";
import { getDb } from "@/db/client";
import { studentReport } from "@/db/classes";
import { requireTeacher } from "@/lib/auth/session";
import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";
import { formatDuration } from "@/lib/practice/summary";

export const metadata: Metadata = { title: "Student report" };

export default function StudentPage(props: PageProps<"/teach/classes/[id]/students/[studentId]">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <Suspense fallback={<div className="h-80 animate-pulse rounded-xl bg-surface-2" />}>
        <Report params={props.params} />
      </Suspense>
    </div>
  );
}

async function Report({ params }: { params: PageProps<"/teach/classes/[id]/students/[studentId]">["params"] }) {
  await connection();
  const teacher = await requireTeacher();
  const { id, studentId } = await params;
  const classId = Number(id);
  // Null unless the student is in one of this teacher's classes.
  const r = Number.isInteger(classId) ? await studentReport(getDb(), teacher.id, classId, studentId) : null;
  if (!r) notFound();
  const typed = r.skillMap.types.filter((t) => t.attempts > 0);

  return (
    <>
      <Link href={`/teach/classes/${r.classId}`} className="text-sm text-muted hover:text-accent">
        ← {r.className}
      </Link>
      <h1 className="display mt-2 text-4xl sm:text-5xl text-ink" data-testid="student-name">
        {r.name}
      </h1>
      <Link href={`/profile/${studentId}`} className="mt-1 inline-block text-sm font-medium text-accent hover:underline">
        Profile and goal
      </Link>
      <p className="mt-1 text-sm text-muted">
        Level {r.level === null ? "not placed yet" : `Band ${r.level.toFixed(1)}`}
        {r.skillMap.weakestType && ` · weakest type: ${QUESTION_TYPE_LABELS[r.skillMap.weakestType.key]}`}
        {r.skillMap.weakestSkill && ` · weakest sub-skill: ${SKILL_LABELS[r.skillMap.weakestSkill.key]}`}
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-label="Question types">
          <h2 className="font-semibold text-ink">Question types</h2>
          {typed.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No answers yet.</p>
          ) : (
            <ul className="mt-2">
              {typed.map((t) => (
                <MasteryBar key={t.key} label={QUESTION_TYPE_LABELS[t.key]} entry={t} weakest={r.skillMap.weakestType?.key === t.key} testId={`type-${t.key}`} />
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-label="Sub-skills">
          <h2 className="font-semibold text-ink">Sub-skills</h2>
          <ul className="mt-2">
            {r.skillMap.skills.map((s) => (
              <MasteryBar key={s.key} label={SKILL_LABELS[s.key]} entry={s} weakest={r.skillMap.weakestSkill?.key === s.key} testId={`skill-${s.key}`} />
            ))}
          </ul>
        </section>
      </div>

      <section className="mt-8" aria-label="Class readings">
        <h2 className="text-lg font-semibold text-ink">Class readings</h2>
        {r.classResults.length === 0 ? (
          <p className="mt-2 text-sm text-muted">None yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface text-sm">
            {r.classResults.map((c) => (
              <li key={c.assignmentId} className="flex flex-wrap justify-between gap-2 px-4 py-3">
                <span className="font-medium text-ink">
                  {c.title}
                  {c.kind === "homework" && <span className="ml-2 text-xs font-normal text-muted">homework</span>}
                </span>
                <span className="text-muted">
                  {c.score === null ? "not submitted" : `${c.score}/${c.maxScore}`} · left the app {c.leftCount}× ({formatDuration(c.leftMs)})
                  {c.focusLossCount > 0 && ` · focus lost ${c.focusLossCount}×`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8" aria-label="Error log">
        <h2 className="text-lg font-semibold text-ink">Error log</h2>
        <p className="mt-1 text-sm text-muted">Every wrong answer, classified, with the student&apos;s own explanation when they wrote one.</p>
        {r.mistakes.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No mistakes recorded.</p>
        ) : (
          <ul className="mt-3 space-y-2" data-testid="student-mistakes">
            {r.mistakes.map((m) => (
              <li key={m.id} className="rounded-2xl border border-line bg-surface p-4 sm:p-5 text-sm">
                <p className="text-xs text-muted">
                  {m.passageTitle} · Q{m.number} · {QUESTION_TYPE_LABELS[m.type]} · {m.errorType}
                </p>
                <p className="mt-1 text-ink">{m.prompt}</p>
                <p className="mt-1">
                  <span className="text-danger">Answered: {m.response || "(blank)"}</span> ·{" "}
                  <span className="text-success">Correct: {m.correctAnswer}</span>
                </p>
                {m.note && <p className="mt-1 italic text-muted">“{m.note}”</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
