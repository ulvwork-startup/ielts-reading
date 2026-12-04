import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { MockExam } from "@/components/mock/mock-exam";
import { MockReview } from "@/components/mock/mock-review";
import { TimeCoach } from "@/components/practice/time-coach";
import { getDb } from "@/db/client";
import { getMock, mockMaterial, mockReview } from "@/db/mock";
import { getLevel } from "@/db/progress";
import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";
import { MOCK_DURATION_MS } from "@/lib/mock/mock";
import { formatDuration, summarize } from "@/lib/practice/summary";
import { PASSAGE_TARGET_MS, timeReport } from "@/lib/practice/timing";
import type { ItemResponse } from "@/lib/practice/types";
import { requireUserId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Mock test" };

/** Server time when the page is rendered: the exam clock corrects for the browser's clock with it. */
const serverNow = () => Date.now();

export default function MockTestPage(props: PageProps<"/mock/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto mt-8 h-[70vh] max-w-6xl animate-pulse rounded-xl bg-surface-2" />}>
      <MockView params={props.params} />
    </Suspense>
  );
}

async function MockView({ params }: { params: PageProps<"/mock/[id]">["params"] }) {
  await connection();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const db = getDb();
  let row;
  try {
    row = await getMock(db, (await requireUserId()), id);
  } catch {
    notFound();
  }
  if (row.status === "abandoned") notFound();

  if (row.status === "in_progress") {
    // Only public passages (no answers, no evidence) go to the browser before submitting.
    return (
      <MockExam
        id={row.id}
        passages={await mockMaterial(db, row)}
        deadlineAt={row.deadlineAt.getTime()}
        serverNow={serverNow()}
        initialResponses={row.responses as Record<number, ItemResponse>}
        initialTiming={row.timing ?? { perQuestionMs: {}, perPassageMs: {} }}
      />
    );
  }

  const { passages } = await mockReview(db, (await requireUserId()), id);
  const items = passages.flatMap((p) => p.items);
  const byType = summarize(items).byType.sort((a, b) => a.marks / a.max - b.marks / b.max);
  const usedMs = Math.min(MOCK_DURATION_MS, (row.submittedAt ?? row.deadlineAt).getTime() - row.startedAt.getTime());
  const report = timeReport(
    items.map((i) => ({ number: i.number, type: i.type, marks: i.maxMarks, correct: i.correct, timeMs: row.timing?.perQuestionMs[i.number] ?? null })),
    usedMs,
    MOCK_DURATION_MS,
  );
  const level = await getLevel(db, (await requireUserId()));

  return (
    <div className="mx-auto max-w-[90rem] space-y-6 px-4 py-8">
      <Link href="/mock" className="text-sm text-muted hover:text-accent">
        ← Mock tests
      </Link>
      <section className="rounded-xl border border-accent/40 bg-surface p-6" data-testid="mock-result">
        <div className="flex flex-wrap items-end gap-x-12 gap-y-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Score</p>
            <p className="font-reading text-5xl font-semibold text-ink" data-testid="mock-score">
              {row.score}/40
            </p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Estimated band</p>
            <p className="font-reading text-5xl font-semibold text-ink" data-testid="mock-band">
              {row.band?.toFixed(1)}
            </p>
          </div>
          <div className="text-sm text-muted">
            <p>Time used: {formatDuration(usedMs)} of 60:00{row.autoSubmitted ? " (submitted automatically when time ran out)" : ""}</p>
            {level !== null && (
              <p>
                Your path level: Band {level.toFixed(1)} ·{" "}
                <Link href="/path" className="text-accent hover:underline">
                  My path
                </Link>
              </p>
            )}
          </div>
        </div>
        <p className="mt-3 text-xs text-muted">
          Estimated with the commonly published Academic Reading conversion table. Real IELTS tests adjust the table slightly for each paper, so treat this as a guide, not an official score.
        </p>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">By passage</h2>
            <table className="mt-2 w-full text-sm" data-testid="mock-by-passage">
              <tbody>
                {passages.map((p, pi) => (
                  <tr key={p.slug} className="border-t border-line">
                    <td className="py-1.5 text-ink">
                      {pi + 1}. {p.title} <span className="text-xs text-muted">(band {p.band.toFixed(1)})</span>
                    </td>
                    <td className="py-1.5 text-right tabular-nums text-ink">
                      {p.score}/{p.maxScore}
                    </td>
                    <td className={`py-1.5 pl-3 text-right tabular-nums ${p.timeMs > PASSAGE_TARGET_MS ? "text-danger" : "text-muted"}`}>
                      {formatDuration(p.timeMs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">By question type (weakest first)</h2>
            <table className="mt-2 w-full text-sm" data-testid="mock-by-type">
              <tbody>
                {byType.map((t) => (
                  <tr key={t.type} className="border-t border-line">
                    <td className="py-1.5 text-ink">{QUESTION_TYPE_LABELS[t.type]}</td>
                    <td className="py-1.5 text-right tabular-nums text-ink">
                      {t.marks}/{t.max}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <TimeCoach report={report} title="Time analysis (60-minute test)" />

      <MockReview passages={passages} />
    </div>
  );
}
