"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The teacher's live view, acted out with sample students: answers come in, Olivia leaves the app and comes back,
 * Emma submits. Every frame is computed from one step number. It runs only while it is on screen, and stands
 * still (at a frame that shows every state) under reduced motion.
 */
const TOTAL = 13;
const LAST = 15;
const STILL = 6;
const TICK = 1500;

type Status = "Reading" | "Left the app" | "Focus lost" | "Submitted";
const TONE: Record<Status, string> = {
  Reading: "bg-[#4fcf8e]",
  "Left the app": "bg-[#ff6b85]",
  "Focus lost": "bg-[#ffd977]",
  Submitted: "bg-[#e9f542]",
};
const EVENTS = [
  { at: 2, text: "Olivia left the app at Q3" },
  { at: 4, text: "Emma submitted" },
  { at: 5, text: "Jack lost focus at Q5" },
  { at: 8, text: "Olivia came back after 9 s" },
  { at: 13, text: "Daniel submitted" },
];

function rows(t: number): { name: string; status: Status; done: number }[] {
  const daniel = Math.min(TOTAL, 6 + Math.floor((t * 7) / 13));
  return [
    { name: "Daniel", status: t >= 13 ? "Submitted" : "Reading", done: daniel },
    { name: "Olivia", status: t >= 2 && t < 8 ? "Left the app" : "Reading", done: 2 + Math.max(0, Math.floor((t - 7) / 2)) },
    { name: "Jack", status: t >= 5 && t < 8 ? "Focus lost" : "Reading", done: 4 + (t >= 8 ? Math.floor((t - 6) / 2) : 0) },
    { name: "Emma", status: t >= 4 ? "Submitted" : "Reading", done: t >= 3 ? 13 : 12 },
  ];
}

export function LiveClass() {
  const [t, setT] = useState(STILL);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const io = new IntersectionObserver(
      ([e]) => {
        clearInterval(timer);
        if (e.isIntersecting) timer = setInterval(() => setT((x) => (x >= LAST ? 0 : x + 1)), TICK);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      clearInterval(timer);
      io.disconnect();
    };
  }, []);

  const list = rows(t);
  const left = 760 - t * 3;
  const feed = EVENTS.filter((e) => e.at <= t).slice(-2).reverse();

  return (
    <figure ref={ref} aria-label="Example of the live class view" className="min-w-0 border-t-2 border-[#e9f542] pt-5">
      <div aria-hidden>
        <div className="flex items-baseline justify-between text-sm">
          <span className="flex items-center gap-2 font-semibold tabular-nums">
            <span className="live-dot h-2 w-2 rounded-full bg-[#4fcf8e]" />
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} left
          </span>
          <span className="tabular-nums text-[#a6a79f]">{list.filter((r) => r.status === "Submitted").length} of 4 submitted</span>
        </div>
        <ul className="mt-3 border-t border-white/15">
          {list.map((r) => (
            <li key={r.name} className="border-b border-white/15 py-4">
              <div className="flex items-baseline gap-3">
                <span className="w-16 text-lg font-semibold">{r.name}</span>
                <span key={r.status} className="rise flex items-center gap-2 text-sm">
                  <span className={`h-2.5 w-2.5 ${TONE[r.status]}`} />
                  {r.status}
                </span>
                <span className="ml-auto text-sm tabular-nums text-[#a6a79f]">{r.done === TOTAL ? "All 13 answered" : `Question ${r.done + 1}`}</span>
              </div>
              <div className="mt-3 grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1">
                {Array.from({ length: TOTAL }, (_, i) => (
                  <span key={i} className={`h-1.5 transition-colors duration-300 ${i < r.done ? "bg-[#f7f7f3]" : "bg-white/15"}`} />
                ))}
              </div>
            </li>
          ))}
        </ul>
        <ul className="mt-4 h-12 space-y-1 overflow-hidden text-sm text-[#a6a79f]">
          {feed.map((e) => (
            <li key={e.at} className="rise first:text-[#f7f7f3]">
              {e.text}
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="mt-3 text-sm text-[#a6a79f]">Sample class. “Focus lost” is a hint, never proof.</figcaption>
    </figure>
  );
}
