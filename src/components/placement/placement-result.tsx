import Link from "next/link";
import type { PlacementResult } from "@/db/placement";
import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";
import { MAX_BAND, MIN_BAND } from "@/lib/placement/irt";

const CEFR_TEXT: Record<PlacementResult["cefr"], string> = {
  A2: "Elementary",
  B1: "Intermediate",
  B2: "Upper intermediate",
  C1: "Advanced",
  C2: "Proficient",
};

const pos = (band: number) => `${((band - MIN_BAND) / (MAX_BAND - MIN_BAND)) * 100}%`;

/** Placement result: estimated band, CEFR, likely range and where the path starts. */
export function PlacementResultView({ result, justFinished = false }: { result: PlacementResult; justFinished?: boolean }) {
  const minutes = Math.max(1, Math.round(result.durationMs / 60000));
  const ticks = [];
  for (let b = MIN_BAND; b <= MAX_BAND; b += 0.5) ticks.push(b);

  return (
    <section className="rounded-xl border border-accent/40 bg-surface p-6" data-testid="placement-result">
      <p className="text-sm text-muted">{justFinished ? "Your result" : "Your last placement result"}</p>
      <div className="mt-2 flex flex-wrap items-end gap-x-10 gap-y-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Estimated band</p>
          <p className="font-reading text-5xl font-semibold text-ink" data-testid="placement-band">
            {result.band.toFixed(1)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">CEFR level</p>
          <p className="font-reading text-3xl font-semibold text-ink" data-testid="placement-cefr">
            {result.cefr} <span className="text-base font-normal text-muted">{CEFR_TEXT[result.cefr]}</span>
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Your path starts at</p>
          <p className="font-reading text-3xl font-semibold text-ink" data-testid="placement-level">
            Band {result.level.toFixed(1)}
          </p>
        </div>
      </div>

      {/* Likely range on the band scale */}
      <figure className="mt-6" aria-label={`Likely range: band ${result.low.toFixed(1)} to ${result.high.toFixed(1)}`}>
        <div className="relative h-8">
          <div className="absolute inset-x-0 top-3.5 h-1 rounded bg-surface-2" />
          <div
            className="absolute top-2.5 h-3 rounded bg-accent-soft"
            style={{ left: pos(result.low), width: `calc(${pos(result.high)} - ${pos(result.low)})` }}
            title={`Likely range ${result.low.toFixed(1)}–${result.high.toFixed(1)}`}
          />
          <div
            className="absolute top-1 h-6 w-2 -translate-x-1/2 rounded-full bg-accent ring-2 ring-surface"
            style={{ left: pos(result.band) }}
            title={`Estimated band ${result.band.toFixed(1)}`}
          />
        </div>
        <div className="relative mt-1 h-4 text-[11px] tabular-nums text-muted">
          {ticks
            .filter((b) => Number.isInteger(b))
            .map((b) => (
              <span key={b} className="absolute -translate-x-1/2" style={{ left: pos(b) }}>
                {b}
              </span>
            ))}
        </div>
        <figcaption className="mt-2 text-sm text-muted">
          {result.low === result.high
            ? `Likely band: ${result.band <= MIN_BAND ? "below 4.0" : result.band.toFixed(1)}.`
            : `Likely range: band ${result.low.toFixed(1)}–${result.high.toFixed(1)}.`}{" "}
          This is an estimate from {result.maxScore} questions in{" "}
          {minutes} min, not an official score; it sharpens as you practise.
        </figcaption>
      </figure>

      <details className="mt-5 text-sm">
        <summary className="cursor-pointer text-muted hover:text-ink">Question sets in this test</summary>
        <table className="mt-2 w-full max-w-lg text-left">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 font-medium">Set</th>
              <th className="py-1 font-medium">Question type</th>
              <th className="py-1 font-medium">Passage band</th>
              <th className="py-1 text-right font-medium">Score</th>
            </tr>
          </thead>
          <tbody>
            {result.steps.map((s, i) => (
              <tr key={i} className="border-t border-line">
                <td className="py-1 tabular-nums">{i + 1}</td>
                <td className="py-1">{QUESTION_TYPE_LABELS[s.type]}</td>
                <td className="py-1 tabular-nums">{s.band.toFixed(1)}</td>
                <td className="py-1 text-right tabular-nums">
                  {s.score}/{s.maxScore}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/path" className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong">
          Go to my path
        </Link>
        <Link href="/skills" className="rounded-lg border border-line px-4 py-2 text-sm text-ink hover:border-accent">
          See my skill map
        </Link>
      </div>
    </section>
  );
}
