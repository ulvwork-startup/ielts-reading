/**
 * The IELTS band scale from 4 to 9 with the learner's level and goal on it.
 * On load the filled track draws to the level and the marker slides there (CSS only; reduced motion: no slide).
 */
const MIN = 4;
const MAX = 9;
const at = (band: number) => `${((Math.min(MAX, Math.max(MIN, band)) - MIN) / (MAX - MIN)) * 100}%`;

export function BandScale({ level, goal }: { level: number; goal: number | null }) {
  const ticks = Array.from({ length: (MAX - MIN) * 2 + 1 }, (_, i) => MIN + i * 0.5);
  return (
    <figure className="-mx-5 overflow-x-clip px-5 sm:-mx-6 sm:px-6" aria-label={`Your level: Band ${level.toFixed(1)}${goal ? `, goal Band ${goal.toFixed(1)}` : ""}`}>
      <div className="relative h-24" aria-hidden>
        {/* Track */}
        <div className="absolute inset-x-0 top-12 h-2 rounded-full bg-surface-2" />
        <div className="fill-in absolute left-0 top-12 h-2 rounded-full bg-accent" style={{ width: at(level) }} />
        {/* Goal flag */}
        {goal !== null && goal > level && (
          <div className="absolute top-11 -translate-x-1/2" style={{ left: at(goal) }}>
            <div className="h-4 w-1 rounded-full bg-highlight ring-2 ring-surface" />
          </div>
        )}
        {/* Level marker */}
        <div className="absolute inset-x-0 top-0">
          <div className="marker-in relative" style={{ transform: `translateX(${at(level)})` }}>
            <div className="absolute -translate-x-1/2">
              <div className="whitespace-nowrap rounded-lg bg-ink px-2.5 py-1 text-sm font-semibold tabular-nums text-surface">
                Band {level.toFixed(1)}
              </div>
              <div className="mx-auto h-4 w-0.5 bg-ink" />
              <div className="mx-auto -mt-0.5 h-4 w-4 rounded-full border-[3px] border-surface bg-accent shadow-[0_0_0_1px_var(--accent)]" />
            </div>
          </div>
        </div>
      </div>
      <div className="relative -mt-4 h-5 text-xs tabular-nums text-muted" aria-hidden>
        {ticks
          .filter((t) => Number.isInteger(t))
          .map((t) => (
            <span key={t} className="absolute -translate-x-1/2" style={{ left: at(t) }}>
              {t}
            </span>
          ))}
      </div>
      {goal !== null && goal > level && (
        <figcaption className="mt-3 flex items-center gap-2 text-sm text-muted">
          <span aria-hidden className="h-3 w-1 rounded-full bg-highlight ring-1 ring-ink/20" />
          Goal: Band {goal.toFixed(1)}, {(goal - level).toFixed(1)} to go
        </figcaption>
      )}
    </figure>
  );
}
