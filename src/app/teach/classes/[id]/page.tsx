import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { classAnalytics, DEFAULT_ASSIGNMENT_MINUTES, listTeacherClasses } from "@/db/classes";
import { listPassages } from "@/db/content";
import { requireTeacher } from "@/lib/auth/session";
import { QUESTION_TYPE_LABELS, QUESTION_TYPES, type QuestionType } from "@/lib/content/schema";
import { startAssignmentAction } from "../../actions";

export const metadata: Metadata = { title: "Class" };

export default function ClassPage(props: PageProps<"/teach/classes/[id]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Suspense fallback={<div className="h-80 animate-pulse rounded-xl bg-surface-2" />}>
        <ClassView params={props.params} />
      </Suspense>
    </div>
  );
}

const pct = (m: number) => Math.round(m * 100);
/** Mastery cell colour: red below 60%, amber below 80%, green from 80% (the level-up bar). */
const cellClass = (m: number) => (m < 0.6 ? "bg-danger/15 text-danger" : m < 0.8 ? "bg-highlight text-ink" : "bg-success/15 text-success");

async function ClassView({ params }: { params: PageProps<"/teach/classes/[id]">["params"] }) {
  await connection();
  const teacher = await requireTeacher();
  const id = Number((await params).id);
  const db = getDb();
  // classAnalytics returns null unless this teacher owns the class.
  const data = Number.isInteger(id) ? await classAnalytics(db, teacher.id, id) : null;
  if (!data) notFound();
  const [passages, summaries] = await Promise.all([listPassages(db), listTeacherClasses(db, teacher.id)]);
  const open = summaries.find((c) => c.id === id)?.openAssignmentId ?? null;
  const nameOf = new Map(data.students.map((s) => [s.userId, s.name]));
  const typesSeen = QUESTION_TYPES.filter((t) => data.students.some((s) => s.mastery[t] !== undefined));

  return (
    <>
      <Link href="/teach" className="text-sm text-muted hover:text-accent">
        ← My classes
      </Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-reading text-3xl font-semibold text-ink">{data.name}</h1>
          <p className="mt-1 text-sm text-muted">{data.students.length} students</p>
        </div>
        <div className="rounded-xl border border-line bg-surface px-5 py-3 text-center">
          <p className="text-xs uppercase tracking-wide text-muted">Join code</p>
          <p className="font-mono text-3xl font-semibold tracking-[0.3em] text-ink" data-testid="class-code">
            {data.code}
          </p>
        </div>
      </div>

      <section className="mt-8 rounded-xl border border-line bg-surface p-5" aria-label="Start a reading">
        <h2 className="font-semibold text-ink">Start a reading in class</h2>
        {open ? (
          <p className="mt-2 text-sm">
            A reading is running.{" "}
            <Link href={`/teach/live/${open}`} className="font-medium text-accent hover:underline">
              Open the live view
            </Link>
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted">Students see it at once under My classes. Answers stay on the server until they submit.</p>
        )}
        <form action={startAssignmentAction} className="mt-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="classId" value={data.id} />
          <label className="text-sm font-medium text-ink">
            Passage
            <select name="slug" required className="mt-1 block max-w-md rounded-lg border border-line bg-surface px-3 py-2 text-ink">
              {passages.map((p) => (
                <option key={p.slug} value={p.slug}>
                  Band {p.difficulty.toFixed(1)} · {p.title} ({p.questionCount} q)
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-ink">
            Minutes
            <input
              name="minutes"
              type="number"
              min={5}
              max={90}
              defaultValue={DEFAULT_ASSIGNMENT_MINUTES}
              className="mt-1 block w-24 rounded-lg border border-line bg-surface px-3 py-2 text-ink"
            />
          </label>
          <button type="submit" className="rounded-lg bg-accent px-4 py-2 font-medium text-surface hover:bg-accent-strong">
            {open ? "Start a new reading" : "Start reading"}
          </button>
        </form>
      </section>

      <section className="mt-8" aria-label="Skills by student">
        <h2 className="text-lg font-semibold text-ink">Question types by student</h2>
        <p className="mt-1 text-sm text-muted">
          Mastery from each student&apos;s own answers (class readings and their own practice). Red is below 60%, green
          is 80% or more. Click a name for the full report.
        </p>
        {data.students.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No students yet. Give them the join code.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full text-sm" data-testid="class-heatmap">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="px-3 py-2 font-medium">Student</th>
                  <th className="px-3 py-2 font-medium">Level</th>
                  {typesSeen.map((t) => (
                    <th key={t} className="px-2 py-2 font-medium" title={QUESTION_TYPE_LABELS[t]}>
                      {QUESTION_TYPE_LABELS[t]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.students.map((s) => (
                  <tr key={s.userId} className="border-b border-line last:border-0">
                    <td className="px-3 py-2">
                      <Link href={`/teach/classes/${data.id}/students/${s.userId}`} className="font-medium text-accent hover:underline">
                        {s.name}
                      </Link>
                    </td>
                    <td className="px-3 py-2 tabular-nums text-muted">{s.level === null ? "—" : s.level.toFixed(1)}</td>
                    {typesSeen.map((t) => {
                      const m = s.mastery[t];
                      return (
                        <td key={t} className="px-2 py-2">
                          {m === undefined ? (
                            <span className="text-muted">·</span>
                          ) : (
                            <span className={`inline-block min-w-12 rounded px-1.5 py-0.5 text-center tabular-nums ${cellClass(m)}`}>{pct(m)}%</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {data.groups.length > 0 && (
        <section className="mt-8" aria-label="Who needs what">
          <h2 className="text-lg font-semibold text-ink">Who needs what</h2>
          <p className="mt-1 text-sm text-muted">Students grouped by their weakest question type (below 60%).</p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2" data-testid="class-groups">
            {data.groups.map((g) => (
              <li key={g.type} className="rounded-xl border border-line bg-surface p-4">
                <p className="font-medium text-ink">{QUESTION_TYPE_LABELS[g.type as QuestionType] ?? g.type}</p>
                <p className="mt-1 text-sm text-muted">{g.userIds.map((u) => nameOf.get(u)).join(", ")}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8" aria-label="Class readings">
        <h2 className="text-lg font-semibold text-ink">Class readings</h2>
        {data.assignments.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No readings yet.</p>
        ) : (
          <ul className="mt-3 space-y-4">
            {data.assignments.map((a) => (
              <li key={a.id} className="rounded-xl border border-line bg-surface p-5" data-testid={`assignment-${a.id}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-ink">{a.title}</p>
                  <p className="text-sm text-muted">
                    {new Date(a.startedAt).toLocaleDateString("en-GB")} · {a.submitted} submitted
                    {a.averagePct !== null && ` · average ${a.averagePct}%`} ·{" "}
                    <Link href={`/teach/live/${a.id}`} className="text-accent hover:underline">
                      {a.status === "open" ? "Live view" : "Details"}
                    </Link>
                  </p>
                </div>
                {a.questions.length > 0 && (
                  <>
                    <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted">Hardest questions</p>
                    <ul className="mt-1 space-y-1 text-sm" data-testid="hardest-questions">
                      {a.questions.slice(0, 5).map((q) => (
                        <li key={q.number} className="flex flex-wrap gap-x-2">
                          <span className="font-medium text-ink">Q{q.number}</span>
                          <span className="text-muted">{QUESTION_TYPE_LABELS[q.type]}</span>
                          <span className="tabular-nums">
                            {q.correct}/{q.answered} right
                          </span>
                          {q.wrongBy.length > 0 && <span className="text-danger">wrong: {q.wrongBy.map((u) => nameOf.get(u) ?? "?").join(", ")}</span>}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
