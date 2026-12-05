import Link from "next/link";
import { connection } from "next/server";
import { getDb } from "@/db/client";
import { listPassages, type PassageSummary } from "@/db/content";
import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";

/** Reads passages from the database. Wrap in <Suspense>: it runs at request time. */
export async function PassageList() {
  // Read at request time so newly added passages appear without a rebuild.
  await connection();
  const passages = await listPassages(getDb());
  if (passages.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-line p-6 text-sm text-muted">
        No passages yet. Run <code className="font-mono">npm run db:setup</code> to add the sample passages.
      </p>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {passages.map((p) => (
        <li key={p.id}>
          <PassageCard passage={p} />
        </li>
      ))}
    </ul>
  );
}

function PassageCard({ passage }: { passage: PassageSummary }) {
  return (
    <Link
      href={`/passages/${passage.slug}`}
      className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-5 sm:p-6 transition hover:border-accent hover:shadow-sm"
    >
      <div className="mb-3 flex items-center justify-between text-xs">
        <span className="rounded-full bg-accent-soft px-2.5 py-1 font-medium text-accent-strong">
          Band {passage.difficulty.toFixed(1)}
        </span>
        <span className="text-muted">{passage.topic}</span>
      </div>
      <h3 className="text-xl font-semibold tracking-tight leading-snug text-ink group-hover:text-accent">
        {passage.title}
      </h3>
      <p className="mt-2 text-sm text-muted">
        {passage.wordCount} words · {passage.questionCount} questions
      </p>
      <ul className="mt-4 flex flex-wrap gap-1.5">
        {passage.questionTypes.map((t) => (
          <li key={t} className="rounded border border-line px-1.5 py-0.5 text-xs text-muted">
            {QUESTION_TYPE_LABELS[t]}
          </li>
        ))}
      </ul>
    </Link>
  );
}

export function PassageListSkeleton() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy>
      {[0, 1, 2].map((i) => (
        <li key={i} className="h-48 animate-pulse rounded-xl border border-line bg-surface-2" />
      ))}
    </ul>
  );
}
