"use client";

import { useEffect, useState } from "react";

/** Number of vocabulary cards due, kept current when words are added or reviewed on the page. */
export function DueBadge({ initial }: { initial: number }) {
  const [n, setN] = useState(initial);
  useEffect(() => {
    const on = (e: Event) => setN(Number((e as CustomEvent).detail) || 0);
    window.addEventListener("vocab:due", on);
    return () => window.removeEventListener("vocab:due", on);
  }, []);
  if (n <= 0) return null;
  return (
    <span className="ml-1 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-surface" data-testid="nav-due" aria-label={`${n} due`}>
      {n}
    </span>
  );
}
