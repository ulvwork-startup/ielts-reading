"use client";

import { useEffect, useMemo, useState } from "react";
import { setHomeworkAction, startAssignmentAction } from "@/app/teach/actions";
import { dueAtProblem } from "@/lib/classroom/classroom";
import { QUESTION_TYPE_LABELS, type QuestionType } from "@/lib/content/schema";

export type PassageChoice = {
  slug: string;
  title: string;
  /** Null for the teacher's own uploaded passage (feature 30): its band is unknown. */
  band: number | null;
  topic: string;
  words: number;
  questions: number;
  types: QuestionType[];
  preview: string;
};

/** "YYYY-MM-DDTHH:mm" in the browser's time zone, for <input type="datetime-local">. */
function toLocalInput(t: number) {
  const d = new Date(t);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Default due time: a week from today at 23:59, local time. */
function defaultDue() {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  d.setHours(23, 59, 0, 0);
  return toLocalInput(d.getTime());
}

/**
 * Teacher picks the passage and the time for a class reading (now, in class) or homework (due later, feature 31).
 * Filters by band and question type; each card shows what the passage trains and the start of the text.
 */
export function StartReadingForm({
  classId,
  students,
  code,
  passages,
  defaultMinutes,
  initialMode = "live",
  initialSlug = null,
}: {
  initialMode?: "live" | "homework";
  /** Preselected passage (from the teacher's Passages page, feature 34). */
  initialSlug?: string | null;
  classId: number;
  students: number;
  code: string;
  passages: PassageChoice[];
  defaultMinutes: number;
}) {
  const bands = useMemo(() => [...new Set(passages.flatMap((p) => (p.band === null ? [] : [p.band])))].sort((a, b) => a - b), [passages]);
  const hasOwn = passages.some((p) => p.band === null);
  const bandLabel = (b: number | null) => (b === null ? "Own material" : `Band ${b.toFixed(1)}`);
  const types = useMemo(() => [...new Set(passages.flatMap((p) => p.types))], [passages]);
  const [band, setBand] = useState<string>("all");
  const [type, setType] = useState<string>("all");
  const [slug, setSlug] = useState<string | null>(passages.some((p) => p.slug === initialSlug) ? initialSlug : null);
  const shown = passages.filter(
    (p) =>
      (band === "all" || (band === "own" ? p.band === null : p.band === Number(band))) &&
      (type === "all" || p.types.includes(type as QuestionType)),
  );
  const chosen = passages.find((p) => p.slug === slug) ?? null;
  const [mode, setMode] = useState<"live" | "homework">(initialMode);
  // Set after mount: the default depends on the browser's clock and time zone.
  const [due, setDue] = useState("");
  // The browser clock, refreshed every 30 s, to check the due time ("at least 10 minutes from now").
  const [clock, setClock] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only default
    setDue(defaultDue());
    setClock(Date.now());
    const id = setInterval(() => setClock(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const dueMs = due ? new Date(due).getTime() : Number.NaN;
  const dueProblem = mode === "homework" && due && clock ? dueAtProblem(dueMs, clock) : null;

  return (
    <form action={mode === "homework" ? setHomeworkAction : startAssignmentAction} className="space-y-6" aria-label="Start a reading">
      <input type="hidden" name="classId" value={classId} />
      {mode === "homework" && <input type="hidden" name="dueAt" value={Number.isFinite(dueMs) ? dueMs : ""} />}

      <fieldset className="inline-flex rounded-xl border border-line bg-surface p-1" role="radiogroup" aria-label="When">
        {(
          [
            ["live", "In class now"],
            ["homework", "Homework"],
          ] as const
        ).map(([m, label]) => (
          <label
            key={m}
            className={`relative cursor-pointer rounded-lg px-4 py-2 text-sm font-medium ${mode === m ? "bg-accent text-surface" : "text-muted hover:text-ink"}`}
          >
            <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="sr-only" />
            {label}
          </label>
        ))}
      </fieldset>
      <p className="-mt-3 text-sm text-muted">
        {mode === "live"
          ? "Opens at once for every student, with one end time for everyone; you watch it live."
          : "Students start it whenever they like before the due time; each one's timer runs from their own start. The tutor and the answers stay closed until they submit."}
      </p>
      {students === 0 && (
        <p className="rounded-xl border border-warn bg-warn px-4 py-3 text-sm text-warn-ink" data-testid="no-students-warning">
          No students have joined this class yet. Give them the code <strong className="font-mono tracking-widest">{code}</strong>{" "}
          (they type it under <em>My classes</em>). You can start now: students who join later still see the reading.
        </p>
      )}

      <fieldset className="flex flex-wrap items-end gap-3">
        <legend className="sr-only">Filters</legend>
        <label className="text-sm font-medium text-ink">
          Band
          <select value={band} onChange={(e) => setBand(e.target.value)} className="mt-1 block rounded-lg border border-line bg-surface px-3 py-2 text-ink">
            <option value="all">All bands</option>
            {hasOwn && <option value="own">My uploads</option>}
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
        <span className="pb-2 text-sm text-muted">{shown.length} passages</span>
      </fieldset>

      <ul className="grid max-h-[60vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2" role="radiogroup" aria-label="Passage">
        {shown.map((p) => (
          <li key={p.slug} role="presentation">
            <label
              // relative: the hidden radio stays inside its card, so picking one does not scroll the page away
              className={`relative block h-full cursor-pointer rounded-xl border p-4 transition ${slug === p.slug ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-accent"}`}
            >
              <input type="radio" name="slug" value={p.slug} required checked={slug === p.slug} onChange={() => setSlug(p.slug)} className="sr-only" />
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-ink">{p.title}</span>
                <span className="shrink-0 text-sm font-medium text-ink">{bandLabel(p.band)}</span>
              </span>
              <span className="mt-1 block text-xs text-muted">
                {p.topic} · {p.words} words · {p.questions} questions
              </span>
              <span className="mt-1 block text-xs text-muted">{p.types.map((t) => QUESTION_TYPE_LABELS[t]).join(" · ")}</span>
              <span className="mt-2 line-clamp-3 font-reading text-sm text-ink/80">{p.preview}</span>
            </label>
          </li>
        ))}
      </ul>

      <div className="sticky bottom-16 -mx-4 flex flex-wrap items-end gap-3 border-t border-line bg-bg px-4 py-3 md:bottom-0">
        <label className="text-sm font-medium text-ink">
          Minutes
          <input
            name="minutes"
            type="number"
            min={5}
            max={90}
            defaultValue={defaultMinutes}
            className="mt-1 block w-24 rounded-lg border border-line bg-surface px-3 py-2 text-ink"
          />
        </label>
        {mode === "homework" && (
          <label className="text-sm font-medium text-ink">
            Due
            <input
              type="datetime-local"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              required
              aria-invalid={dueProblem ? true : undefined}
              aria-describedby={dueProblem ? "due-problem" : undefined}
              className="mt-1 block rounded-lg border border-line bg-surface px-3 py-2 text-ink"
            />
          </label>
        )}
        <p className="flex-1 pb-2 text-sm text-muted" data-testid="chosen-passage">
          {chosen ? (
            <>
              Selected: <strong className="text-ink">{chosen.title}</strong> ({bandLabel(chosen.band)})
            </>
          ) : (
            "Choose a passage above."
          )}
        </p>
        <button
          type="submit"
          disabled={!chosen || (mode === "homework" && (!due || Boolean(dueProblem)))}
          className="rounded-lg bg-accent px-5 py-2.5 font-medium text-surface hover:bg-accent-strong disabled:opacity-50"
        >
          {mode === "homework" ? "Set homework" : "Start reading for the class"}
        </button>
        {dueProblem && (
          <p id="due-problem" role="alert" className="basis-full text-sm text-danger">
            {dueProblem}
          </p>
        )}
      </div>
    </form>
  );
}
