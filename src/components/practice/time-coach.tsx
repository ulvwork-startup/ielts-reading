import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";
import type { TimeReport } from "@/lib/practice/timing";
import { formatDuration } from "@/lib/practice/summary";

const secs = (ms: number) => `${Math.round(ms / 1000)} s`;

/** Time coach (feature 16): time used against the 20-minute target and the slowest question types. */
export function TimeCoach({ report, title = "Time coach" }: { report: TimeReport; title?: string }) {
  const over = report.overMs > 0;
  const pct = Math.min(100, (report.totalMs / report.targetMs) * 100);
  const maxAvg = Math.max(report.perQuestionTargetMs, ...report.byType.map((t) => t.avgMs));
  return (
    <section className="rounded-xl border border-line bg-surface p-5" data-testid="time-coach" aria-label={title}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
        <p className={`text-sm font-medium ${over ? "text-danger" : "text-success"}`} data-testid="time-vs-target">
          {formatDuration(report.totalMs)} of {formatDuration(report.targetMs)} {over ? `· ${formatDuration(report.overMs)} over` : "· within target"}
        </p>
      </div>
      <div className="relative mt-2 h-2.5 rounded-full bg-surface-2" title={`${formatDuration(report.totalMs)} used of ${formatDuration(report.targetMs)}`}>
        <span className={`absolute inset-y-0 left-0 rounded-full ${over ? "bg-danger" : "bg-accent"}`} style={{ width: `max(4px, ${pct}%)` }} />
      </div>
      <p className="mt-3 text-sm text-ink">{report.advice}</p>

      {report.byType.length > 0 && (
        <>
          <p className="mt-4 text-xs text-muted">
            Seconds per question by type (budget about {secs(report.perQuestionTargetMs)}, marked by the line)
          </p>
          <ul className="mt-1 space-y-1.5">
            {report.byType.map((t) => (
              <li key={t.type} className="grid grid-cols-[minmax(0,11rem)_1fr_3.5rem] items-center gap-3 text-sm" data-testid={`time-type-${t.type}`}>
                <span className="truncate text-ink">
                  {t.overBudget && (
                    <span className="mr-1 text-danger" aria-label="Over budget">
                      ▲
                    </span>
                  )}
                  {QUESTION_TYPE_LABELS[t.type]}
                </span>
                <span className="relative h-2 rounded-full bg-surface-2" title={`${QUESTION_TYPE_LABELS[t.type]}: ${secs(t.avgMs)} per question`}>
                  <span
                    className={`absolute inset-y-0 left-0 rounded-full ${t.overBudget ? "bg-danger" : "bg-accent"}`}
                    style={{ width: `max(4px, ${(t.avgMs / maxAvg) * 100}%)` }}
                  />
                  <span className="absolute -top-1 bottom-[-4px] w-px bg-ink/60" style={{ left: `${(report.perQuestionTargetMs / maxAvg) * 100}%` }} aria-hidden />
                </span>
                <span className="text-right tabular-nums text-muted">{secs(t.avgMs)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {report.slowest.length > 0 && (
        <p className="mt-3 text-sm text-ink" data-testid="time-slowest">
          Most time lost on: <strong>{report.slowest.map((t) => QUESTION_TYPE_LABELS[t.type]).join(" and ")}</strong>.
        </p>
      )}
      {report.rushedWrong.length > 0 && (
        <p className="mt-1 text-sm text-muted">Answered in under 10 seconds and wrong: question {report.rushedWrong.join(", ")}.</p>
      )}
    </section>
  );
}
