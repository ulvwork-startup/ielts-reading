"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { GroupMaterial } from "@/db/lessons";
import type { Paragraph, QuestionGroup } from "@/lib/content/schema";
import type { LessonContent } from "@/lib/lessons/content";
import type { LessonProgress, LessonStage } from "@/lib/lessons/progress";
import { GroupRound } from "./group-round";
import { GuidedPractice } from "./guided-practice";
import { WorkedExample } from "./worked-example";

type View = "example" | "guided" | "independent";

const STEPS: { view: View; label: string; hint: string }[] = [
  { view: "example", label: "1. Worked example", hint: "See the strategy applied" },
  { view: "guided", label: "2. Guided practice", hint: "Hints and instant feedback" },
  { view: "independent", label: "3. On your own", hint: "80% to pass" },
];

const reached = (stage: LessonStage): View[] =>
  stage === "example" ? ["example"] : stage === "guided" ? ["example", "guided"] : ["example", "guided", "independent"];

export function LessonFlow({
  content,
  progress,
  example,
  guided,
  independent,
}: {
  content: LessonContent;
  progress: LessonProgress;
  example: { passage: { slug: string; title: string; topic: string; difficulty: number; paragraphs: Paragraph[] }; group: QuestionGroup };
  guided: GroupMaterial;
  independent: GroupMaterial;
}) {
  const router = useRouter();
  const [stage, setStage] = useState<LessonStage>(progress.stage);
  const [view, setView] = useState<View>(progress.stage === "passed" ? "independent" : (progress.stage as View));
  const open = reached(stage);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link href="/lessons" className="text-sm text-muted hover:text-accent">
        ← All lessons
      </Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-ink">{content.title}</h1>
          <p className="mt-1 text-muted">{content.tests}</p>
        </div>
        {stage === "passed" && (
          <span className="rounded-full bg-success/15 px-3 py-1 text-sm font-medium text-success">
            ✓ Passed{progress.bestScore !== null ? ` · best ${Math.round(progress.bestScore * 100)}%` : ""}
          </span>
        )}
      </div>

      <details className="mt-5 rounded-2xl border border-line bg-surface p-5 sm:p-6" open={view === "example"}>
        <summary className="cursor-pointer font-semibold text-ink">Strategy</summary>
        <div className="mt-3 grid gap-5 md:grid-cols-2">
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink">
            {content.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <div className="text-sm">
            <p className="font-semibold text-danger">Common traps</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-ink">
              {content.traps.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <p className="mt-3 text-muted">⏱ {content.timeTip}</p>
          </div>
        </div>
      </details>

      <nav className="mt-6 grid gap-2 sm:grid-cols-3" aria-label="Lesson stages">
        {STEPS.map((s) => {
          const enabled = open.includes(s.view);
          return (
            <button
              key={s.view}
              type="button"
              disabled={!enabled}
              onClick={() => setView(s.view)}
              aria-current={view === s.view ? "step" : undefined}
              className={`rounded-lg border px-4 py-2.5 text-left transition ${
                view === s.view
                  ? "border-accent bg-accent-soft"
                  : enabled
                    ? "border-line bg-surface hover:border-accent"
                    : "border-line bg-surface opacity-50"
              }`}
            >
              <span className="block text-sm font-semibold text-ink">{s.label}</span>
              <span className="text-xs text-muted">{enabled ? s.hint : "Locked"}</span>
            </button>
          );
        })}
      </nav>

      <div className="mt-6">
        {view === "example" && (
          <WorkedExample
            passage={example.passage}
            group={example.group}
            onDone={() => {
              setStage((s) => (s === "example" ? "guided" : s));
              setView("guided");
            }}
          />
        )}
        {view === "guided" && (
          <GuidedPractice
            key={`${guided.ref.slug}-${guided.ref.groupIndex}`}
            material={guided}
            onDone={() => {
              setStage((s) => (s === "example" || s === "guided" ? "independent" : s));
              setView("independent");
            }}
          />
        )}
        {view === "independent" && (
          <GroupRound
            key={`${independent.ref.slug}-${independent.ref.groupIndex}`}
            material={independent}
            mode="lesson"
            lessonType={content.type}
            onDone={(r) => {
              if (r.progress?.stage === "passed") {
                router.push("/lessons");
              } else {
                router.refresh(); // loads a new set of questions for the next try
              }
            }}
          >
            <p className="rounded-lg bg-surface-2 px-4 py-3 text-sm text-muted">
              No hints this time. Use the strategy, then check all answers together. You need 80% to pass the lesson.
            </p>
          </GroupRound>
        )}
      </div>
    </div>
  );
}
