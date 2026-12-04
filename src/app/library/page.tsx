import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { listPassages } from "@/db/content";
import { getLevel } from "@/db/progress";
import { requireUserId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Library" };

/**
 * Leveled pleasure-reading library (feature 19; extensive reading, Jeon & Day 2016): read for
 * interest at or just below your level, no questions. Uses the existing approved passages only.
 */
export default function LibraryPage(props: PageProps<"/library">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="font-reading text-3xl font-semibold text-ink">Library</h1>
      <p className="mt-1 max-w-2xl text-muted">
        Read for pleasure: choose topics you like, at a level that feels easy. Lots of easy reading builds speed and vocabulary. No questions here.
      </p>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-xl bg-surface-2" />}>
        <LibraryContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function LibraryContent({ searchParams }: { searchParams: PageProps<"/library">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const db = getDb();
  const [all, level] = await Promise.all([listPassages(db), getLevel(db, (await requireUserId()))]);
  const passages = all.filter((p) => p.track === "academic");
  const topics = [...new Set(passages.map((p) => p.topic))].sort((a, b) => a.localeCompare(b));
  const topic = typeof sp.topic === "string" && topics.includes(sp.topic) ? sp.topic : "";
  // Default: comfortable reading = at or up to one band below the learner's level.
  const levelFilter = typeof sp.level === "string" ? sp.level : level !== null ? "easy" : "all";
  const shown = passages
    .filter((p) => !topic || p.topic === topic)
    .filter((p) => (levelFilter === "easy" && level !== null ? p.difficulty <= Math.min(level, 8.5) && p.difficulty >= Math.min(level, 8.5) - 1 : true))
    .filter((p) => (levelFilter !== "all" && levelFilter !== "easy" ? p.difficulty === Number(levelFilter) : true));
  const bands = [...new Set(passages.map((p) => p.difficulty))].sort((a, b) => a - b);

  return (
    <div className="mt-8 space-y-6">
      <form className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4" data-testid="library-filters">
        <label className="text-sm text-ink">
          <span className="block text-xs font-medium uppercase tracking-wide text-muted">Topic</span>
          <select name="topic" defaultValue={topic} className="mt-1 rounded-lg border border-line bg-surface px-3 py-2" aria-label="Topic">
            <option value="">All topics</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-ink">
          <span className="block text-xs font-medium uppercase tracking-wide text-muted">Level</span>
          <select name="level" defaultValue={levelFilter} className="mt-1 rounded-lg border border-line bg-surface px-3 py-2" aria-label="Level">
            {level !== null && <option value="easy">Easy for me (Band {Math.max(4, Math.min(level, 8.5) - 1).toFixed(1)}–{Math.min(level, 8.5).toFixed(1)})</option>}
            <option value="all">All levels</option>
            {bands.map((b) => (
              <option key={b} value={String(b)}>
                Band {b.toFixed(1)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong">
          Show
        </button>
        <span className="text-sm text-muted" data-testid="library-count">
          {shown.length} {shown.length === 1 ? "text" : "texts"}
        </span>
      </form>

      {shown.length === 0 ? (
        <p className="text-sm text-muted">Nothing matches. Try another topic or level.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="library-list">
          {shown.map((p) => (
            <li key={p.slug}>
              <Link href={`/library/${p.slug}`} className="group flex h-full flex-col rounded-xl border border-line bg-surface p-5 transition hover:border-accent" data-testid="library-item">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent-strong">Band {p.difficulty.toFixed(1)}</span>
                  <span className="text-muted" data-testid="library-topic">
                    {p.topic}
                  </span>
                </div>
                <span className="font-reading text-xl font-semibold leading-snug text-ink group-hover:text-accent">{p.title}</span>
                <span className="mt-auto pt-2 text-xs text-muted">
                  {p.wordCount} words · about {Math.max(1, Math.round(p.wordCount / 200))} min
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
