"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { QUESTION_TYPE_LABELS, type QuestionType } from "@/lib/content/schema";

export type BrowsePassage = {
  slug: string;
  title: string;
  band: number;
  topic: string;
  words: number;
  questions: number;
  types: QuestionType[];
  preview: string;
};

/** Teacher passage browser (feature 34): filter the shared bank by band, question type and words in the title or topic. */
export function PassageBrowser({ passages }: { passages: BrowsePassage[] }) {
  const bands = useMemo(() => [...new Set(passages.map((p) => p.band))].sort((a, b) => a - b), [passages]);
  const types = useMemo(() => [...new Set(passages.flatMap((p) => p.types))], [passages]);
  const [band, setBand] = useState("all");
  const [type, setType] = useState("all");
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = passages.filter(
    (p) =>
      (band === "all" || p.band === Number(band)) &&
      (type === "all" || p.types.includes(type as QuestionType)) &&
      (!needle || p.title.toLowerCase().includes(needle) || p.topic.toLowerCase().includes(needle)),
  );

  return (
    <div className="space-y-5">
      <fieldset className="flex flex-wrap items-end gap-3">
        <legend className="sr-only">Filters</legend>
        <label className="text-sm font-medium text-ink">
          Search
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Title or topic"
            className="mt-1 block w-56 rounded-lg border border-line bg-surface px-3 py-2 text-ink focus:border-accent focus:outline-none"
          />
        </label>
        <label className="text-sm font-medium text-ink">
          Band
          <select value={band} onChange={(e) => setBand(e.target.value)} className="mt-1 block rounded-lg border border-line bg-surface px-3 py-2 text-ink">
            <option value="all">All bands</option>
            {bands.map((b) => (
              <option key={b} value={b}>
                Band {b.toFixed(1)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-ink">
          Question type
          <select value={type} onChange={(e) => setType(e.target.value)} className="mt-1 block rounded-lg border border-line bg-surface px-3 py-2 text-ink">
            <option value="all">All types</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {QUESTION_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
        <span className="pb-2 text-sm text-muted" data-testid="passage-count">
          {shown.length} passages
        </span>
      </fieldset>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface px-4 py-6 text-sm text-muted">
          No passage matches these filters.{" "}
          <button
            type="button"
            onClick={() => {
              setBand("all");
              setType("all");
              setQ("");
            }}
            className="font-medium text-accent hover:underline"
          >
            Clear filters
          </button>
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2" data-testid="teacher-passages">
          {shown.map((p) => (
            <li key={p.slug}>
              <Link href={`/teach/passages/${p.slug}`} className="block h-full rounded-xl border border-line bg-surface p-4 transition hover:border-accent">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-ink">{p.title}</span>
                  <span className="shrink-0 text-sm font-medium text-ink">Band {p.band.toFixed(1)}</span>
                </span>
                <span className="mt-1 block text-xs text-muted">
                  {p.topic} · {p.words} words · {p.questions} questions
                </span>
                <span className="mt-1 block text-xs text-muted">{p.types.map((t) => QUESTION_TYPE_LABELS[t]).join(" · ")}</span>
                <span className="mt-2 line-clamp-3 font-reading text-sm text-ink/80">{p.preview}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
