"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Holds the pen strokes and bars inside it until they scroll into view, then lets them draw once.
 * The server HTML shows the finished state, so nothing is missing without JavaScript: only after mounting,
 * and only when it is still below the fold, is the block "armed" (see "Scroll moments" in globals.css).
 */
export function InView({ children, className, amount = 0.35 }: { children: React.ReactNode; className?: string; amount?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "armed" | "seen">("idle");
  useEffect(() => {
    const el = ref.current;
    if (!el || el.getBoundingClientRect().top < window.innerHeight) return;
    setState("armed");
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        setState("seen");
        io.disconnect();
      },
      // A block taller than the screen could never reach a high ratio: the bottom margin does the waiting.
      { rootMargin: `0px 0px -${Math.round(amount * 50)}% 0px` },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [amount]);
  return (
    <div ref={ref} className={className} data-view={state}>
      {children}
    </div>
  );
}
