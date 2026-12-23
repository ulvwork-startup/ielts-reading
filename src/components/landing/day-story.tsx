"use client";

import { useEffect, useRef, useState } from "react";

/**
 * One coached day as four scenes. On wide screens the steps scroll past a sheet that stays put and acts out the
 * step being read; on phones each step carries its own scene. The scenes are CSS, switched on by data-on.
 */
const STEPS = [
  {
    title: "Find the leak",
    text: "The coach reads your latest answers and names one focus, with the reason: you wrote FALSE for NOT GIVEN in 6 of your last 10.",
    Scene: Diagnose,
  },
  {
    title: "Learn from your own mistake",
    text: "One of your wrong answers, solved step by step, with the sentence that proves it marked in the passage.",
    Scene: Learn,
  },
  {
    title: "Practise where it is hard enough",
    text: "Targeted questions that keep you between 70 and 85% right. Then a timed full passage, to see if it holds in exam conditions.",
    Scene: Practise,
  },
  {
    title: "Measure it",
    text: "Before and after, from your recorded answers. If nothing moved, the coach says so and changes the plan.",
    Scene: Measure,
  },
];

export function DayStory() {
  const [at, setAt] = useState(0);
  const items = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    // The step crossing the middle of the screen is the one being read.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setAt(items.current.indexOf(e.target as HTMLLIElement));
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    items.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div className="grid gap-x-16 lg:grid-cols-2">
      <ol>
        {STEPS.map(({ title, text, Scene }, i) => (
          <li
            key={title}
            ref={(el) => {
              items.current[i] = el;
            }}
            className="border-t-2 border-ink py-8 lg:flex lg:min-h-[62vh] lg:flex-col lg:justify-center lg:border-t-0 lg:py-0"
          >
            <div className={`transition-opacity duration-300 ${i === at ? "" : "lg:opacity-45"}`}>
              <h3 className="display text-3xl text-ink sm:text-5xl">{title}</h3>
              <p className="mt-4 max-w-md font-reading text-xl leading-relaxed text-ink">{text}</p>
            </div>
            <div className="scene relative mt-6 h-64 bg-paper lg:hidden" data-on={i === at} aria-hidden>
              <Scene />
            </div>
          </li>
        ))}
      </ol>
      <div className="hidden lg:block" aria-hidden>
        <div className="sticky top-[calc(50vh-12rem)] h-96 border-t-2 border-ink bg-paper">
          {STEPS.map(({ title, Scene }, i) => (
            <div key={title} className={`scene absolute inset-0 transition-opacity duration-300 ${i === at ? "opacity-100" : "opacity-0"}`} data-on={i === at}>
              <Scene />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const frame = "absolute inset-0 flex flex-col justify-center px-6 sm:px-10";
const WRONG = new Set([1, 2, 4, 6, 7, 9]);

function Diagnose() {
  return (
    <div className={frame}>
      <p className="text-sm text-muted">Last 10 answers</p>
      <div className="mt-3 grid grid-cols-10 gap-1.5 sm:gap-2">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className="relative block aspect-square bg-surface-2">
            {WRONG.has(i) && <span className="scene-pop absolute inset-0 bg-marker-pink" style={{ ["--i" as string]: i }} />}
          </span>
        ))}
      </div>
      <p className="mt-8 text-sm text-muted">Today’s focus</p>
      <p className="display mt-1 text-[1.75rem] text-ink sm:text-4xl">
        <span className="marker-full scene-draw">True / False / Not Given</span>
      </p>
    </div>
  );
}

function Learn() {
  return (
    <div className={frame}>
      <p className="font-reading text-lg leading-relaxed text-ink sm:text-2xl sm:leading-relaxed">
        In the second year, <span className="marker-full scene-draw">harvests rose by a fifth</span> in both valleys.
      </p>
      <p className="mt-5 font-semibold text-ink sm:text-lg">The farmers earned more money.</p>
      <p className="mt-2 flex items-baseline gap-5 text-lg font-semibold sm:text-xl">
        <span className="relative text-muted">
          FALSE
          <span className="scene-strike absolute -inset-x-1 top-1/2 h-1 bg-marker-pink" />
        </span>
        <span className="scene-late text-success">NOT GIVEN</span>
      </p>
      <p className="scene-late mt-2 text-sm text-muted">The text gives the harvest, not the income.</p>
    </div>
  );
}

function Practise() {
  return (
    <div className={frame}>
      <div className="flex justify-between text-sm text-muted">
        <span>Too hard</span>
        <span>Too easy</span>
      </div>
      <div className="relative mt-3 h-14 bg-surface-2">
        <span className="absolute inset-y-0 left-[70%] w-[15%] bg-highlight" />
        <span className="scene-dial absolute inset-0">
          <span className="absolute -inset-y-2 left-0 w-1 bg-ink" />
        </span>
      </div>
      <p className="mt-3 pl-[70%] text-sm font-semibold tabular-nums text-ink">70–85%</p>
      <p className="mt-3 text-sm text-muted">Right answers in a set. The next set gets harder or easier to stay inside the marks.</p>
    </div>
  );
}

function Measure() {
  return (
    <div className={frame}>
      {[
        ["Before", 50, "bg-muted"],
        ["After", 71, "bg-highlight"],
      ].map(([k, v, tone], i) => (
        <div key={k} className={i ? "mt-5" : ""}>
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted">{k}</span>
            <span className="display text-4xl tabular-nums text-ink sm:text-5xl">{v}%</span>
          </div>
          <div className="mt-2 h-5 bg-surface-2">
            <div className={`scene-fill h-full ${tone}`} style={{ width: `${v}%`, ["--i" as string]: i * 4 }} />
          </div>
        </div>
      ))}
      <p className="mt-5 text-sm text-muted">Example learner, timed full passages.</p>
    </div>
  );
}
