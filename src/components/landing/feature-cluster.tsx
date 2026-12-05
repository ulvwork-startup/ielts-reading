/**
 * Hero illustration for the landing page: four tiles for what makes the app different, around the brand mark.
 * Each tile floats gently and its icon acts out the feature (a highlighter sweeps a line, the focus ring
 * tightens, review cards flip, classmates come online). CSS only; all of it stops under reduced motion.
 */
export function FeatureCluster() {
  return (
    <div className="relative mx-auto aspect-[1/1.12] w-full max-w-[30rem] sm:aspect-square" aria-hidden>
      {/* Ruled paper behind the tiles, fading out at the edges. */}
      <div className="landing-paper absolute inset-0" />

      <div className="absolute inset-0 grid grid-cols-2 gap-3 pb-10 pt-1 sm:gap-5 sm:p-10">
        <Tile title="Find the evidence" text="Every answer shows the sentence that proves it" delay={0} offset="" tone="bg-highlight/60 text-ink">
          <EvidenceIcon />
        </Tile>
        <Tile title="One focus a day" text="Chosen from your own mistakes" delay={1} offset="translate-y-8" tone="bg-accent-soft text-accent">
          <FocusIcon />
        </Tile>
        <Tile title="Spaced review" text="Words come back just before you forget" delay={2} offset="" tone="bg-success/12 text-success">
          <CardsIcon />
        </Tile>
        <Tile title="Live class" text="Teachers see who is on which question" delay={3} offset="translate-y-8" tone="bg-warn text-warn-ink">
          <ClassIcon />
        </Tile>
      </div>

      {/* Centre badge: the brand mark, where the four tiles meet. */}
      <div className="cluster-badge absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 translate-y-[-50%] place-items-center rounded-full bg-accent shadow-lg ring-4 ring-surface sm:h-24 sm:w-24 sm:translate-y-[-30%] sm:ring-8">
        <svg viewBox="0 0 28 28" className="h-8 w-8 sm:h-11 sm:w-11">
          <rect x="6" y="7" width="16" height="2" rx="1" fill="white" opacity="0.55" />
          <rect className="badge-stroke" x="5" y="11.5" width="18" height="5" rx="1.5" fill="var(--highlight)" />
          <rect x="6" y="13" width="12" height="2" rx="1" fill="#171a22" opacity="0.8" />
          <rect x="6" y="19" width="10" height="2" rx="1" fill="white" opacity="0.55" />
        </svg>
      </div>
    </div>
  );
}

function Tile({ title, text, delay, offset, tone, children }: { title: string; text: string; delay: number; offset: string; tone: string; children: React.ReactNode }) {
  return (
    <div className={`h-full ${offset}`}>
      <div className="cluster-float h-full" style={{ ["--i" as string]: delay }}>
      <div className="cluster-tile flex h-full flex-col items-center justify-center rounded-3xl border border-line bg-surface p-4 text-center shadow-lg sm:p-5">
        <div className={`grid h-14 w-14 place-items-center rounded-2xl ${tone}`}>{children}</div>
        <p className="mt-3 text-sm font-semibold text-ink sm:text-base">{title}</p>
        <p className="mt-1 hidden text-xs leading-snug text-muted sm:block">{text}</p>
      </div>
      </div>
    </div>
  );
}

function EvidenceIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
      <rect x="5" y="7" width="22" height="2.5" rx="1.25" fill="currentColor" opacity="0.35" />
      <rect className="icon-sweep" x="4" y="13.25" width="24" height="5.5" rx="2" fill="var(--highlight)" />
      <rect x="5" y="14.75" width="17" height="2.5" rx="1.25" fill="currentColor" />
      <rect x="5" y="22.5" width="14" height="2.5" rx="1.25" fill="currentColor" opacity="0.35" />
    </svg>
  );
}

function FocusIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
      <circle className="icon-ring" cx="16" cy="16" r="12" stroke="currentColor" strokeWidth="2" opacity="0.35" />
      <circle cx="16" cy="16" r="7" stroke="currentColor" strokeWidth="2" />
      <circle cx="16" cy="16" r="2.5" fill="currentColor" />
    </svg>
  );
}

function CardsIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
      <rect x="9" y="5" width="16" height="20" rx="3" stroke="currentColor" strokeWidth="2" opacity="0.35" />
      <g className="icon-flip">
        <rect x="6" y="8" width="16" height="20" rx="3" fill="var(--surface)" stroke="currentColor" strokeWidth="2" />
        <rect x="10" y="14" width="8" height="2" rx="1" fill="currentColor" />
        <rect x="10" y="19" width="5" height="2" rx="1" fill="currentColor" opacity="0.5" />
      </g>
    </svg>
  );
}

function ClassIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
      {[8, 16, 24].map((cx, i) => (
        <g key={cx}>
          <circle cx={cx} cy="12" r="3.5" fill="currentColor" opacity="0.85" />
          <path d={`M${cx - 5} 24c0-3 2.2-5 5-5s5 2 5 5`} stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
          <circle className="icon-online" cx={cx + 3} cy="9" r="2" fill="var(--success)" stroke="var(--warn)" strokeWidth="1.5" style={{ animationDelay: `${i * 0.5}s` }} />
        </g>
      ))}
    </svg>
  );
}
