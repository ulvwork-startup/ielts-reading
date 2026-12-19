import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { getPassageBySlug, listPassages, type PassageSummary } from "@/db/content";
import { vocabularyNeeded } from "@/lib/content/lexical";
import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";
import { bankReport } from "@/lib/generation/report";
import { describeResponse, itemPrompt } from "@/lib/practice/display";
import { describeCorrectAnswer } from "@/lib/practice/grading";
import { setReviewStatusAction } from "./actions";
import { requireReviewer } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Content review" };

export default function ReviewPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="display text-4xl sm:text-5xl text-ink">Content review</h1>
      <p className="mt-1 text-muted">
        AI-generated passages. A second model answers every question without seeing the key; passages it fully agrees
        with are published automatically, the rest wait here.
      </p>
      <Suspense fallback={<div className="mt-8 h-64 animate-pulse rounded-xl bg-surface-2" />}>
        <ReviewContent />
      </Suspense>
    </div>
  );
}

async function ReviewContent() {
  await connection();
  // Shows answer keys: reviewers only (REVIEW_EMAILS), everyone else gets the not-found screen.
  await requireReviewer();
  const db = getDb();
  const all = await listPassages(db, { status: "all" });
  const generated = all.filter((p) => p.source === "ai_generated");
  const report = bankReport(all);
  const pending = generated.filter((p) => p.status === "needs_review");
  const rejected = generated.filter((p) => p.status === "rejected");
  const approved = generated.filter((p) => p.status === "approved");

  return (
    <>
      <section className="mt-6 grid gap-3 sm:grid-cols-4" aria-label="Bank summary">
        <Stat label="Generated" value={String(report.generated)} />
        <Stat label="Blind-check agreement" value={`${(report.agreementRate * 100).toFixed(1)}%`} hint={`${report.questionsChecked} questions`} />
        <Stat label="Waiting for review" value={String(report.byStatus.needs_review)} />
        <Stat label="Generation cost" value={`$${report.totalCost.toFixed(2)}`} hint={`$${report.avgCostPerPassage.toFixed(3)} per passage`} />
      </section>

      <h2 className="mt-10 text-lg font-semibold text-ink">Needs review ({pending.length})</h2>
      {pending.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Nothing waiting.</p>
      ) : (
        <ul className="mt-3 space-y-4">
          {pending.map((p) => (
            <li key={p.slug}>
              <ReviewCard summary={p} />
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-10 text-lg font-semibold text-ink">Rejected automatically ({rejected.length})</h2>
      <ul className="mt-3 space-y-4">
        {rejected.map((p) => (
          <li key={p.slug}>
            <ReviewCard summary={p} />
          </li>
        ))}
      </ul>

      <h2 className="mt-10 text-lg font-semibold text-ink">Published ({approved.length})</h2>
      <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
        {approved.map((p) => (
          <li key={p.slug} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
            <span className="w-16 font-medium text-accent-strong">Band {p.difficulty.toFixed(1)}</span>
            <Link href={`/passages/${p.slug}`} className="flex-1 text-ink hover:text-accent">
              {p.title}
            </Link>
            <span className="text-xs text-muted">{p.questionTypes.map((t) => QUESTION_TYPE_LABELS[t]).join(", ")}</span>
            <StatusForm slug={p.slug} status="needs_review" label="Unpublish" subtle />
          </li>
        ))}
      </ul>
    </>
  );
}

async function ReviewCard({ summary }: { summary: PassageSummary }) {
  const passage = await getPassageBySlug(getDb(), summary.slug, { includeUnapproved: true });
  const g = summary.generation;
  if (!passage || !g) return null;
  const verdicts = new Map(g.verification.map((v) => [v.number, v]));
  const profile = summary.lexicalProfile;

  return (
    <article className="rounded-2xl border border-line bg-surface p-5 sm:p-6" data-testid={`review-${summary.slug}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold tracking-tight text-ink">{summary.title}</h3>
          <p className="mt-1 text-xs text-muted">
            Target band {summary.difficulty.toFixed(1)} · vocabulary estimate {summary.estimatedDifficulty?.toFixed(1) ?? "?"} ·{" "}
            {summary.wordCount} words · {summary.questionCount} questions · ${g.usage.totalCost.toFixed(3)}
          </p>
          {profile && (
            <p className="mt-0.5 text-xs text-muted">
              Coverage: top 2000 words {(profile.coverage.k2 * 100).toFixed(1)}%, NGSL+NAWL{" "}
              {(profile.coverage.academic * 100).toFixed(1)}% · 95% coverage needs {vocabularyNeeded(profile, 0.95)}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <StatusForm slug={summary.slug} status="approved" label="Approve" />
          {summary.status !== "rejected" && <StatusForm slug={summary.slug} status="rejected" label="Reject" danger />}
        </div>
      </div>

      {g.flags.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-lg bg-danger/5 p-3 text-sm text-danger">
          {g.flags.map((f) => (
            <li key={f}>⚑ {f}</li>
          ))}
        </ul>
      )}

      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-medium text-accent">Questions, key and blind answers</summary>
        <ol className="mt-3 space-y-2 text-sm">
          {passage.questionGroups.flatMap((group) =>
            group.items.map((item) => {
              const v = verdicts.get(item.number);
              return (
                <li key={item.number} className={`rounded-md p-2 ${v && !v.agrees ? "bg-danger/5" : "bg-surface-2"}`}>
                  <p>
                    <span className="mr-2 font-semibold">Q{item.number}</span>
                    <span className="text-xs text-muted">{QUESTION_TYPE_LABELS[group.type]}</span>
                  </p>
                  <p className="mt-0.5">{itemPrompt(group, item)}</p>
                  <p className="mt-1 text-xs">
                    <span className="text-muted">Key:</span> <span className="font-medium text-success">{describeCorrectAnswer(group, item)}</span>
                    <span className="ml-4 text-muted">Blind solver:</span>{" "}
                    <span className={v?.agrees ? "text-success" : "font-medium text-danger"}>{describeResponse(v?.verifierAnswer)}</span>
                  </p>
                  {v && !v.agrees && v.verifierReason && <p className="mt-0.5 text-xs italic text-muted">“{v.verifierReason}”</p>}
                  {item.evidence[0] && (
                    <p className="mt-0.5 font-reading text-xs text-ink">
                      {item.evidence[0].paragraph}: “{item.evidence[0].quote}”
                    </p>
                  )}
                </li>
              );
            }),
          )}
        </ol>
      </details>

      <details className="mt-2">
        <summary className="cursor-pointer text-sm font-medium text-accent">Passage text</summary>
        <div className="prose-reading mt-3 space-y-3 text-sm text-ink">
          {passage.paragraphs.map((p) => (
            <p key={p.label}>
              <span className="mr-2 font-sans text-xs font-semibold text-accent">{p.label}</span>
              {p.text}
            </p>
          ))}
        </div>
      </details>
    </article>
  );
}

function StatusForm({
  slug,
  status,
  label,
  danger = false,
  subtle = false,
}: {
  slug: string;
  status: "approved" | "rejected" | "needs_review";
  label: string;
  danger?: boolean;
  subtle?: boolean;
}) {
  return (
    <form action={setReviewStatusAction}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="status" value={status} />
      <button
        type="submit"
        className={
          subtle
            ? "text-xs text-muted hover:text-danger"
            : `rounded-md px-3 py-1.5 text-sm font-medium ${danger ? "border border-danger/40 text-danger hover:bg-danger/5" : "bg-accent text-surface hover:bg-accent-strong"}`
        }
      >
        {label}
      </button>
    </form>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{value}</p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}
