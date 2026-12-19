import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { answerKeyLocked, listTeacherClasses } from "@/db/classes";
import { getPassageBySlug } from "@/db/content";
import { requireTeacher } from "@/lib/auth/session";
import { QUESTION_TYPE_LABELS, type QuestionGroup } from "@/lib/content/schema";
import { itemPrompt } from "@/lib/practice/display";
import { describeCorrectAnswer } from "@/lib/practice/grading";

export const metadata: Metadata = { title: "Passage (teacher)" };

/** Feature 34: one bank passage for a teacher: whole text, every question, the answer key with evidence, and "use in a class". */
export default function TeachPassagePage(props: PageProps<"/teach/passages/[slug]">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <Suspense fallback={<div className="h-[70vh] animate-pulse rounded-xl bg-surface-2" />}>
        <View params={props.params} />
      </Suspense>
    </div>
  );
}

/** What a group shows above its items: the list to choose from, or the text with the gaps. */
function groupMaterial(group: QuestionGroup): { options?: { key: string; text: string }[]; lines?: string[] } {
  switch (group.type) {
    case "matching_headings":
      return { options: group.headings };
    case "matching_features":
      return { options: group.features };
    case "matching_sentence_endings":
      return { options: group.endings };
    case "summary_completion":
      return { lines: [group.text], options: group.wordBank };
    case "note_completion":
      return { lines: group.text.split("\n") };
    case "table_completion":
      return { lines: group.rows.map((r) => r.join(" | ")) };
    case "flow_chart_completion":
      return { lines: group.steps };
    case "diagram_label_completion":
      return { lines: group.labels };
    default:
      return {};
  }
}

const gaps = (s: string) => s.replace(/\{\{(\d+)\}\}/g, (_m, n) => `(${n}) _____`);

async function View({ params }: { params: PageProps<"/teach/passages/[slug]">["params"] }) {
  await connection();
  const teacher = await requireTeacher();
  const { slug } = await params;
  const db = getDb();
  const p = await getPassageBySlug(db, slug);
  if (!p) notFound();
  const [locked, classes] = await Promise.all([answerKeyLocked(db, teacher.id, p.id), listTeacherClasses(db, teacher.id)]);
  const questionCount = p.questionGroups.reduce((n, g) => n + g.items.length, 0);

  return (
    <>
      <Link href="/teach/passages" className="text-sm text-muted hover:text-accent">
        ← Passages
      </Link>
      <h1 className="display mt-2 text-4xl sm:text-5xl text-ink">{p.title}</h1>
      <p className="mt-2 text-sm text-muted">
        <span className="rounded-full bg-accent-soft px-2.5 py-1 font-medium text-accent-strong">Band {p.difficulty.toFixed(1)}</span>{" "}
        {p.topic} · {p.wordCount} words · {questionCount} questions
      </p>

      <section className="mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-label="Use in a class">
        <h2 className="font-semibold text-ink">Use in a class</h2>
        {classes.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            You have no class yet.{" "}
            <Link href="/teach" className="font-medium text-accent hover:underline">
              Create one
            </Link>{" "}
            to give this passage as a reading or homework.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-line" data-testid="use-in-class">
            {classes.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
                <span className="flex-1 text-ink">{c.name}</span>
                <Link
                  href={`/teach/classes/${c.id}/start?slug=${encodeURIComponent(p.slug)}`}
                  className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-surface hover:bg-accent-strong"
                >
                  Start in class
                </Link>
                <Link
                  href={`/teach/classes/${c.id}/start?mode=homework&slug=${encodeURIComponent(p.slug)}`}
                  className="rounded-lg border border-line px-3 py-1.5 text-sm font-medium text-ink hover:border-accent"
                >
                  Set as homework
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section aria-label="Passage text">
          <h2 className="text-lg font-semibold text-ink">Text</h2>
          <div className="prose-reading mt-3 space-y-4 font-reading text-ink">
            {p.paragraphs.map((para) => (
              <p key={para.label}>
                <span className="mr-2 font-sans text-xs font-semibold text-accent">{para.label}</span>
                {para.text}
              </p>
            ))}
          </div>
        </section>

        <section aria-label="Questions and answer key">
          <h2 className="text-lg font-semibold text-ink">Questions and answer key</h2>
          {locked && (
            <p className="mt-3 rounded-xl border border-warn bg-warn px-4 py-3 text-sm text-warn-ink" data-testid="key-locked">
              Another class is doing this passage right now, so its answer key is hidden until that reading or homework
              ends. The questions are below.
            </p>
          )}
          <div className="mt-3 space-y-6" data-testid="teacher-questions">
            {p.questionGroups.map((group, gi) => {
              const m = groupMaterial(group);
              const first = group.items[0]?.number;
              const last = group.items.at(-1)?.number;
              return (
                <div key={gi} className="rounded-xl border border-line bg-surface p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Questions {first === last ? first : `${first}–${last}`} · {QUESTION_TYPE_LABELS[group.type]}
                  </p>
                  <p className="mt-1 text-sm text-ink">{group.instructions}</p>
                  {m.lines && (
                    <div className="mt-2 space-y-1 rounded-lg bg-surface-2 p-3 font-reading text-sm text-ink">
                      {m.lines.map((l, i) => (
                        <p key={i}>{gaps(l)}</p>
                      ))}
                    </div>
                  )}
                  {m.options && (
                    <ul className="mt-2 space-y-0.5 text-sm text-ink">
                      {m.options.map((o) => (
                        <li key={o.key}>
                          <span className="mr-2 font-semibold">{o.key}</span>
                          {o.text}
                        </li>
                      ))}
                    </ul>
                  )}
                  <ol className="mt-3 space-y-3 text-sm">
                    {group.items.map((item) => (
                      <li key={item.number}>
                        <p className="text-ink">
                          <span className="mr-2 font-semibold">{item.number}</span>
                          {itemPrompt(group, item)}
                        </p>
                        {"options" in item && (
                          <ul className="ml-6 mt-1 space-y-0.5 text-ink">
                            {item.options.map((o) => (
                              <li key={o.key}>
                                <span className="mr-2 font-semibold">{o.key}</span>
                                {o.text}
                              </li>
                            ))}
                          </ul>
                        )}
                        {!locked && (
                          <div className="ml-6 mt-1 text-xs" data-testid="answer-key">
                            <p>
                              <span className="text-muted">Answer:</span>{" "}
                              <span className="font-medium text-success">{describeCorrectAnswer(group, item)}</span>
                            </p>
                            {item.evidence[0] && (
                              <p className="mt-0.5 font-reading text-ink/80">
                                {item.evidence[0].paragraph}: “{item.evidence[0].quote}”
                              </p>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
