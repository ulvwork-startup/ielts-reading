"use client";

import { useEffect, useRef, useState } from "react";
import { closeAssignmentAction } from "@/app/teach/actions";
import type { LiveStatus } from "@/lib/classroom/classroom";
import { HEARTBEAT_MS } from "@/lib/classroom/classroom";
import type { LiveView } from "@/db/classes";
import { formatDuration } from "@/lib/practice/summary";
import { LocalTime } from "@/components/shell/local-time";

const STATUS: Record<LiveStatus, { label: string; className: string }> = {
  not_started: { label: "Not started", className: "bg-surface-2 text-muted" },
  working: { label: "Reading", className: "bg-success/15 text-success" },
  away: { label: "Left the app", className: "bg-danger/15 text-danger" },
  unfocused: { label: "Focus lost", className: "bg-warn text-warn-ink" },
  no_signal: { label: "No signal", className: "bg-surface-2 text-muted" },
  submitted: { label: "Submitted", className: "bg-accent-soft text-accent-strong" },
};
const NOT_SUBMITTED = { label: "Not submitted", className: "bg-surface-2 text-muted" };
const MISSED = { label: "Missed", className: "bg-danger/15 text-danger" };

/**
 * Teacher's live view of a class reading or homework (feature 31): polls every ~2.5 s (no WebSocket service).
 * Homework shows its due time instead of a countdown, and "Missed" for students who can no longer do it.
 */
export function LiveMonitor({ initial }: { initial: LiveView }) {
  const [view, setView] = useState(initial);
  const [error, setError] = useState(false);
  const [ending, setEnding] = useState(false);
  // Clock for the countdown: ticks every second, kept in line with the server clock on each poll.
  const [now, setNow] = useState(initial.now);
  const offset = useRef(0);

  useEffect(() => {
    offset.current = initial.now - Date.now();
    const id = setInterval(() => setNow(Date.now() + offset.current), 1000);
    return () => clearInterval(id);
  }, [initial.now]);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const res = await fetch(`/api/teach/live/${initial.assignmentId}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const next: LiveView = await res.json();
        if (!stop) {
          offset.current = next.now - Date.now();
          setView(next);
          setNow(next.now);
          setError(false);
        }
      } catch {
        if (!stop) setError(true);
      }
    };
    const id = setInterval(tick, HEARTBEAT_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [initial.assignmentId]);

  const remaining = Math.max(0, view.startedAt + view.timeLimitMs - now);
  const nameOf = new Map(view.students.map((s) => [s.userId, s.name]));
  const hw = view.kind === "homework";
  const counts = view.students.reduce<Record<string, number>>((m, s) => ({ ...m, [s.status]: (m[s.status] ?? 0) + 1 }), {});

  return (
    <div data-testid="live-monitor">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-line bg-surface px-5 py-3 text-sm">
        {hw ? (
          <span className="text-base text-ink" data-testid="homework-due">
            {view.status === "open" ? "Due " : "Closed · was due "}
            <LocalTime t={view.dueAt!} />
          </span>
        ) : (
          <span className="font-mono text-lg tabular-nums text-ink" aria-label="Time left">
            {view.status !== "open" ? "Closed" : remaining > 0 ? `⏱ ${formatDuration(remaining)} left` : "Time is up"}
          </span>
        )}
        <span className="text-muted">
          {counts.submitted ?? 0}/{view.students.length} submitted
          {view.status === "open" && ` · ${counts.working ?? 0} reading · ${counts.away ?? 0} away`}
        </span>
        <span className={`ml-auto text-xs ${error ? "text-danger" : "text-muted"}`}>{error ? "Connection lost, retrying…" : view.status === "open" ? "Updates every few seconds" : ""}</span>
        {view.status === "open" && (
          <form action={closeAssignmentAction}>
            <input type="hidden" name="assignmentId" value={view.assignmentId} />
            {ending ? (
              <span className="flex flex-wrap items-center gap-2">
                <button type="submit" className="rounded-lg border border-danger px-3 py-1.5 text-sm font-medium text-danger hover:bg-danger/10">
                  End for everyone
                </button>
                <button type="button" onClick={() => setEnding(false)} className="rounded-lg px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-2">
                  Keep it open
                </button>
              </span>
            ) : (
              <button
                key="ask"
                type="button"
                onClick={() => setEnding(true)}
                className="rounded-lg border border-line px-3 py-1.5 text-sm font-medium text-ink hover:border-danger hover:text-danger"
              >
                {hw ? "End homework now" : "End reading"}
              </button>
            )}
          </form>
        )}
      </div>

      {view.status === "open" && view.students.length === 0 && (
        <div className="mt-4 rounded-xl border border-accent bg-accent-soft p-6 text-center" data-testid="live-empty">
          <p className="font-semibold text-ink">No students in this class yet</p>
          <p className="mt-1 text-sm text-muted">Students join under My classes with this code. The reading appears for them at once.</p>
          <p className="mt-3 font-mono text-4xl font-semibold tracking-[0.3em] text-ink">{view.code}</p>
        </div>
      )}
      {view.status === "open" && view.students.length > 0 && (counts.not_started ?? 0) === view.students.length && (
        <p className="mt-4 rounded-lg bg-surface-2 px-4 py-3 text-sm text-muted" data-testid="live-waiting">
          {hw
            ? "Nobody has started yet: students see the homework on their home page and under My classes."
            : "Waiting for students to open the reading: it is on their home page and under My classes."}{" "}
          Class code{" "}
          <strong className="font-mono tracking-widest text-ink">{view.code}</strong>.
        </p>
      )}

      {view.students.length > 0 && (
      <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-sm" data-testid="live-table">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="px-3 py-2 font-medium">Student</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Question</th>
              <th className="px-3 py-2 font-medium">Answered</th>
              <th className="px-3 py-2 font-medium">Left the app</th>
              <th className="px-3 py-2 font-medium">Focus lost*</th>
              <th className="px-3 py-2 font-medium">Score</th>
            </tr>
          </thead>
          <tbody>
            {view.students.map((s) => {
              const over = view.status === "closed" && s.status !== "submitted";
              const st = s.homework === "missed" ? MISSED : over ? NOT_SUBMITTED : STATUS[s.status];
              return (
              <tr key={s.userId} className="border-b border-line last:border-0" data-testid={`live-row-${s.name}`}>
                <td className="px-3 py-2 font-medium text-ink">{s.name}</td>
                <td className="px-3 py-2">
                  <span className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium ${st.className}`}>
                    {s.status === "working" && s.homework !== "missed" && !over && <span aria-hidden className="live-dot h-1.5 w-1.5 rounded-full bg-success" />}
                    <span data-testid="live-status">{st.label}</span>
                  </span>
                </td>
                <td className="px-3 py-2 tabular-nums" data-testid="live-question">
                  {s.currentQuestion === null ? "—" : `Q${s.currentQuestion}`}
                  {s.onQuestionMs !== null && s.currentQuestion !== null && (
                    <span className={`ml-1 text-xs ${s.onQuestionMs > 180_000 ? "text-danger" : "text-muted"}`}>for {formatDuration(s.onQuestionMs)}</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-20 rounded bg-surface-2">
                      <span className="block h-1.5 rounded bg-accent" style={{ width: `${(s.answered / Math.max(1, view.totalQuestions)) * 100}%` }} />
                    </span>
                    <span className="tabular-nums text-muted" data-testid="live-answered">
                      {s.answered}/{view.totalQuestions}
                    </span>
                  </div>
                </td>
                <td className={`px-3 py-2 tabular-nums ${s.leftCount > 0 ? "text-danger" : "text-muted"}`} data-testid="live-left">
                  {s.leftCount}×{s.leftCount > 0 && ` · ${formatDuration(s.leftMs)}`}
                </td>
                <td className="px-3 py-2 tabular-nums text-muted" data-testid="live-focus">
                  {s.focusLossCount}×{s.focusLossCount > 0 && ` · ${formatDuration(s.focusLossMs)}`}
                </td>
                <td className="px-3 py-2 tabular-nums">{s.score === null ? "—" : `${s.score}/${s.maxScore}`}</td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}
      <p className="mt-2 text-xs text-muted">
        “Left the app” is reliable: the reading page was hidden (another tab or app, home screen, screen off). *“Focus
        lost” is only a hint: the page stayed visible but lost focus, which an assistant overlay causes, but so can a
        notification or a system dialog. Treat it as a reason to look, not as proof.
      </p>

      {view.events.length > 0 && (
        <section className="mt-6" aria-label="Activity">
          <h2 className="text-sm font-semibold text-ink">Activity</h2>
          <ul className="mt-2 space-y-1 text-sm" data-testid="live-events">
            {view.events.map((e, i) => (
              <li key={i} className="text-muted">
                <span className="tabular-nums">{new Date(e.at).toLocaleTimeString("en-GB")}</span> ·{" "}
                <span className="text-ink">{nameOf.get(e.userId) ?? "?"}</span>{" "}
                {e.kind === "left" ? "left the app" : "lost focus"}
                {e.question !== null && ` at Q${e.question}`}
                {e.durationMs === null ? " (still away)" : ` for ${formatDuration(e.durationMs)}`}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
