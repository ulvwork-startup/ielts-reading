import Link from "next/link";
import { connection } from "next/server";
import { requireStudent } from "@/lib/auth/session";
import { getDb } from "@/db/client";
import { listPassages, type PassageSummary } from "@/db/content";
import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";

/** Reads passages from the database. Wrap in <Suspense>: it runs at request time. */
export async function PassageList() {
  // Read at request time so newly added passages appear without a rebuild.
  await connection();
  await requireStudent();
  const passages = await listPassages(getDb());
  if (passages.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-line p-6 text-sm text-muted">
        No passages yet. Run <code className="font-mono">npm run db:setup</code> to add the sample passages.
      </p>
    );
  }
  // Grouped by band, easiest first: one ink-ruled list per band instead of a wall of identical cards.
  const bands = [...new Set(passages.map((p) => p.difficulty))].sort((x, y) => x - y);
  return (
    <div className="space-y-12">
      {bands.map((band) => {
        const list = passages.filter((p) => p.difficulty === band);
        return (
          <section key={band} aria-labelledby={`band-${band}`}>
            <div className="flex items-baseline justify-between gap-4">
              <h2 id={`band-${band}`} className="display text-3xl tabular-nums text-ink">
                <span className="marker">Band {band.toFixed(1)}</span>
              </h2>
              <p className="text-sm text-muted">
                {list.length} passage{list.length === 1 ? "" : "s"}
              </p>
            </div>
            <ul className="mt-3 border-t-2 border-ink">
              {list.map((p) => (
                <li key={p.id} className="border-b border-line">
                  <PassageRow passage={p} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function PassageRow({ passage }: { passage: PassageSummary }) {
  return (
    <Link
      href={`/passages/${passage.slug}`}
      className="group grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_auto] sm:items-center sm:px-2"
    >
      <span className="min-w-0">
        <span className="block font-reading text-xl leading-snug text-ink"><span className="row-title">{passage.title}</span></span>
        <span className="mt-0.5 block text-sm text-muted">
          {passage.topic} · {passage.wordCount} words · {passage.questionCount} questions
        </span>
      </span>
      <span className="text-sm text-muted">{passage.questionTypes.map((t) => QUESTION_TYPE_LABELS[t]).join(", ")}</span>
      <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" className="hidden shrink-0 text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-ink sm:block">
        <path d="M8 5l5 5-5 5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Link>
  );
}

export function PassageListSkeleton() {
  return (
    <ul className="space-y-3 border-t-2 border-ink pt-3" aria-busy aria-label="Loading">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="h-16 animate-pulse rounded bg-surface-2" />
      ))}
    </ul>
  );
}
