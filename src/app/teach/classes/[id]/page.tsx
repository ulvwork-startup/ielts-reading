import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { classAnalytics, listTeacherClasses, weeklySummary } from "@/db/classes";
import { LocalTime } from "@/components/shell/local-time";
import type { HomeworkState } from "@/lib/classroom/classroom";
import { requireTeacher } from "@/lib/auth/session";
import { closeAssignmentAction } from "../../actions";
import { QUESTION_TYPE_LABELS, QUESTION_TYPES, type QuestionType } from "@/lib/content/schema";

export const metadata: Metadata = { title: "Class" };

export default function ClassPage(props: PageProps<"/teach/classes/[id]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Suspense fallback={<div className="h-80 animate-pulse rounded-xl bg-surface-2" />}>
        <ClassView params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const pct = (m: number) => Math.round(m * 100);
/** Mastery cell colour: red below 60%, amber below 80%, green from 80% (the level-up bar). */
/** Short column heads teachers know; the full name is in the tooltip and for screen readers. */
const SHORT: Record<QuestionType, string> = {
  true_false_not_given: "T/F/NG",
  yes_no_not_given: "Y/N/NG",
  multiple_choice: "MCQ",
  matching_information: "Info",
  matching_headings: "Headings",
  matching_features: "Features",
  matching_sentence_endings: "Endings",
  sentence_completion: "Sentence",
  summary_completion: "Summary",
  note_completion: "Notes",
  table_completion: "Table",
  flow_chart_completion: "Flow-chart",
  diagram_label_completion: "Diagram",
  short_answer: "Short ans.",
};

const cellClass = (m: number) => (m < 0.6 ? "bg-danger/15 text-danger" : m < 0.8 ? "bg-warn text-warn-ink" : "bg-success/15 text-success");

const HW_STATE: Record<HomeworkState, string> = { to_do: "not started", in_progress: "working on it", submitted: "submitted", missed: "missed" };

async function ClassView({
  params,
  searchParams,
}: {
  params: PageProps<"/teach/classes/[id]">["params"];
  searchParams: PageProps<"/teach/classes/[id]">["searchParams"];
}) {
  await connection();
  const justSet = Number((await searchParams).homework);
  const teacher = await requireTeacher();
  const id = Number((await params).id);
  const db = getDb();
  // classAnalytics returns null unless this teacher owns the class.
  const data = Number.isInteger(id) ? await classAnalytics(db, teacher.id, id) : null;
  if (!data) notFound();
  const week = (await weeklySummary(db, teacher.id, id))!;
  const homework = data.assignments.filter((a) => a.kind === "homework" && a.status === "open");
  const summaries = await listTeacherClasses(db, teacher.id);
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
          <h1 className="display text-4xl sm:text-5xl text-ink">{data.name}</h1>
          <p className="mt-1 text-sm text-muted">{data.students.length} student{data.students.length === 1 ? "" : "s"}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface px-6 py-4 text-center">
          <p className="text-sm text-muted">Join code</p>
          <p className="mt-1 text-3xl font-semibold tracking-[0.25em] tabular-nums text-ink" data-testid="class-code">
            {data.code}
          </p>
        </div>
      </div>

      <section className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-label="Class reading">
        <div>
          <h2 className="font-semibold text-ink">{open ? "A reading is running" : "Reading in class"}</h2>
          <p className="mt-1 text-sm text-muted">
            {open
              ? "Watch who is on which question and who leaves the app."
              : "Choose a passage and the time. It opens at once for every student; answers stay on the server until they submit."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {open && (
            <Link href={`/teach/live/${open}`} className="inline-flex h-11 items-center rounded-xl bg-accent px-5 text-sm font-medium text-surface hover:bg-accent-strong">
              Open the live view
            </Link>
          )}
          {open && (
            <form action={closeAssignmentAction}>
              <input type="hidden" name="assignmentId" value={open} />
              <button type="submit" className="inline-flex h-11 items-center rounded-xl border border-line bg-surface px-5 text-sm font-medium text-ink hover:border-danger hover:text-danger">
                End reading
              </button>
            </form>
          )}
          <Link
            href={`/teach/classes/${data.id}/start`}
            className={open ? "inline-flex h-11 items-center rounded-xl border border-line bg-surface px-5 text-sm font-medium text-ink hover:border-accent" : "inline-flex h-11 items-center rounded-xl bg-accent px-5 text-sm font-medium text-surface hover:bg-accent-strong"}
          >
            {open ? "Start a new reading" : "Start a reading"}
          </Link>
        </div>
      </section>

      <section className="mt-8 rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-label="Homework">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold text-ink">Homework</h2>
            <p className="mt-1 text-sm text-muted">
              A reading due later: students start it when they like, each with their own timer, and you see who did it.
            </p>
          </div>
          <Link
            href={`/teach/classes/${data.id}/start?mode=homework`}
            className="inline-flex h-11 items-center rounded-xl border border-line bg-surface px-5 text-sm font-medium text-ink hover:border-accent"
          >
            Set homework
          </Link>
        </div>
        {justSet > 0 && homework.some((h) => h.id === justSet) && (
          <p role="status" className="mt-4 rounded-lg bg-accent-soft px-4 py-2 text-sm text-accent-strong">
            Homework set. Students see it on their home page and under My classes.
          </p>
        )}
        {homework.length > 0 && (
          <ul className="mt-4 divide-y divide-line border-t border-line" data-testid="open-homework">
            {homework.map((h) => (
              <li key={h.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-ink">{h.title}</p>
                  <p className="text-sm text-muted">
                    Due <LocalTime t={h.dueAt!} /> · {h.submitted} of {data.students.length} submitted
                  </p>
                </div>
                <Link href={`/teach/live/${h.id}`} className="text-sm text-accent hover:underline">
                  Details
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8" aria-label="This week">
        <h2 className="text-lg font-semibold text-ink">This week</h2>
        <p className="mt-1 text-sm text-muted">
          The last 7 days: each student&apos;s own practice and class work. Homework counts once it is done or missed.
          {week.weakestType && (
            <>
              {" "}
              The class&apos;s weakest question type this week:{" "}
              <strong className="text-ink" data-testid="week-weakest-type">
                {QUESTION_TYPE_LABELS[week.weakestType.type as QuestionType] ?? week.weakestType.type}
              </strong>{" "}
              ({week.weakestType.accuracyPct}% right over {week.weakestType.answers} answers).
            </>
          )}
        </p>
        {week.rows.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No students yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full text-sm" data-testid="week-table">
              <thead>
                <tr className="border-b border-line text-left text-sm text-muted">
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-3 py-3 text-right font-medium">Active days</th>
                  <th className="px-3 py-3 text-right font-medium">Answers</th>
                  <th className="px-3 py-3 text-right font-medium">Right</th>
                  <th className="px-3 py-3 text-right font-medium">Minutes</th>
                  <th className="px-3 py-3 text-right font-medium">Homework</th>
                  <th className="px-4 py-3 font-medium">Needs attention</th>
                </tr>
              </thead>
              <tbody>
                {week.rows.map((r) => (
                  <tr key={r.userId} className="border-b border-line last:border-0" data-testid={`week-row-${r.name}`}>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <Link href={`/teach/classes/${data.id}/students/${r.userId}`} className="font-medium text-accent hover:underline">
                        {r.name}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">{r.activeDays}/7</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">{r.answers}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">{r.accuracyPct === null ? "—" : `${r.accuracyPct}%`}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">{r.minutes}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">{r.homeworkSet === 0 ? "—" : `${r.homeworkDone}/${r.homeworkSet}`}</td>
                    <td className="px-4 py-2.5">
                      {r.flags.length === 0 ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <span className="flex flex-wrap gap-1.5">
                          {r.flags.map((f) => (
                            <span key={f} className="rounded-full bg-warn px-2.5 py-0.5 text-xs font-medium text-warn-ink">
                              {f === "no_practice" ? "No practice" : `Missed homework${r.homeworkMissed > 1 ? ` ×${r.homeworkMissed}` : ""}`}
                            </span>
                          ))}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-8" aria-label="Skills by student">
        <h2 className="text-lg font-semibold text-ink">Question types by student</h2>
        <p className="mt-1 text-sm text-muted">
          Mastery from each student&apos;s own answers (class readings and their own practice). Click a name for the full report.
        </p>
        <ul className="mt-3 flex flex-wrap gap-4 text-sm text-muted" aria-label="Colour key">
          <li className="flex items-center gap-2"><span aria-hidden className="h-3 w-3 rounded-sm bg-danger/15 ring-1 ring-danger/30" />Below 60%</li>
          <li className="flex items-center gap-2"><span aria-hidden className="h-3 w-3 rounded-sm bg-warn ring-1 ring-warn-ink/20" />60–79%</li>
          <li className="flex items-center gap-2"><span aria-hidden className="h-3 w-3 rounded-sm bg-success/15 ring-1 ring-success/30" />80% or more</li>
        </ul>
        {data.students.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No students yet. Give them the join code.</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full text-sm" data-testid="class-heatmap">
              <thead>
                <tr className="border-b border-line text-left text-sm text-muted">
                  <th className="sticky left-0 z-10 bg-surface px-4 py-3 font-medium">Student</th>
                  <th className="px-3 py-3 font-medium">Level</th>
                  {typesSeen.map((t) => (
                    <th key={t} className="whitespace-nowrap px-1.5 py-3 text-center font-medium">
                      <abbr title={QUESTION_TYPE_LABELS[t]} className="no-underline" aria-label={QUESTION_TYPE_LABELS[t]}>
                        {SHORT[t]}
                      </abbr>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.students.map((s) => (
                  <tr key={s.userId} className="border-b border-line last:border-0 hover:bg-surface-2/60">
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-surface px-4 py-2">
                      <Link href={`/teach/classes/${data.id}/students/${s.userId}`} className="font-medium text-accent hover:underline">
                        {s.name}
                      </Link>
                    </td>
                    <td className="px-3 py-2 tabular-nums text-ink">{s.level === null ? "—" : s.level.toFixed(1)}</td>
                    {typesSeen.map((t) => {
                      const m = s.mastery[t];
                      return (
                        <td key={t} className="px-1 py-1.5">
                          {m === undefined ? (
                            <span className="grid h-10 min-w-14 place-items-center rounded-lg bg-surface-2/50 text-muted" aria-label="No answers">·</span>
                          ) : (
                            <span className={`grid h-10 min-w-14 place-items-center rounded-lg font-medium tabular-nums ${cellClass(m)}`}>{pct(m)}%</span>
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
              <li key={g.type} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <p className="font-medium text-ink">{QUESTION_TYPE_LABELS[g.type as QuestionType] ?? g.type}</p>
                <p className="mt-1 text-sm text-muted">{g.userIds.map((u) => nameOf.get(u)).join(", ")}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8" aria-label="Class readings">
        <h2 className="text-lg font-semibold text-ink">Readings and homework</h2>
        {data.assignments.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No readings yet.</p>
        ) : (
          <ul className="mt-3 space-y-4">
            {data.assignments.map((a) => (
              <li key={a.id} className="rounded-2xl border border-line bg-surface p-5 sm:p-6" data-testid={`assignment-${a.id}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-ink">
                    {a.kind === "homework" && (
                      <span className="mr-2 rounded-full bg-surface-2 px-2.5 py-0.5 align-middle text-xs font-medium text-muted">Homework</span>
                    )}
                    {a.title}
                  </p>
                  <p className="text-sm text-muted">
                    {a.kind === "homework" ? (
                      <>
                        {a.status === "open" ? "Due" : "Was due"} <LocalTime t={a.dueAt!} />
                      </>
                    ) : (
                      new Date(a.startedAt).toLocaleDateString("en-GB")
                    )}{" "}
                    · {a.submitted} submitted
                    {a.averagePct !== null && ` · average ${a.averagePct}%`} ·{" "}
                    <Link href={`/teach/live/${a.id}`} className="text-accent hover:underline">
                      {a.status === "open" && a.kind === "live" ? "Live view" : "Details"}
                    </Link>
                  </p>
                </div>
                {a.kind === "homework" && a.notSubmitted.length > 0 && (
                  <p className="mt-2 text-sm" data-testid="homework-not-submitted">
                    <span className="text-muted">Not submitted: </span>
                    {a.notSubmitted.map((n, i) => (
                      <span key={n.userId} className={n.state === "missed" ? "text-danger" : "text-ink"}>
                        {i > 0 && ", "}
                        {n.name} ({HW_STATE[n.state]})
                      </span>
                    ))}
                  </p>
                )}
                {a.questions.length > 0 && (
                  <>
                    <p className="mt-3 text-sm font-medium text-muted">Hardest questions</p>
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
