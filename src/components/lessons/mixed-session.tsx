"use client";

import Link from "next/link";
import { useState } from "react";
import type { GroupMaterial } from "@/db/lessons";
import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";
import { GroupRound, type RoundResult } from "./group-round";

/**
 * Interleaved practice (feature 10): one question group per round, the type changes every round.
 * The learner is not told the strategy in advance: recognising the type is part of the practice.
 */
export function MixedSession({ rounds }: { rounds: GroupMaterial[] }) {
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState<RoundResult[]>([]);

  if (index >= rounds.length) {
    const score = done.reduce((n, r) => n + r.score, 0);
    const max = done.reduce((n, r) => n + r.maxScore, 0);
    return (
      <div className="rounded-xl border border-accent/40 bg-surface p-6" data-testid="mixed-summary">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Session complete</h2>
        <p className="mt-1 text-muted">
          {score}/{max} correct across {rounds.length} different question sets.
        </p>
        <ul className="mt-4 space-y-1 text-sm">
          {done.map((r, i) => (
            <li key={i} className="flex justify-between">
              <span>{QUESTION_TYPE_LABELS[r.type]}</span>
              <span className="tabular-nums text-muted">
                {r.score}/{r.maxScore}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex gap-3">
          <Link href="/practice/mixed" className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface">
            New mixed session
          </Link>
          <Link href="/lessons" className="rounded-lg border border-line px-4 py-2 text-sm text-ink">
            Back to lessons
          </Link>
        </div>
      </div>
    );
  }

  const material = rounds[index];
  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <span className="text-sm font-medium text-ink">
          Round {index + 1} of {rounds.length}
        </span>
        <div className="flex gap-1" aria-hidden>
          {rounds.map((_, i) => (
            <span key={i} className={`h-1.5 w-8 rounded ${i < index ? "bg-success" : i === index ? "bg-accent" : "bg-surface-2"}`} />
          ))}
        </div>
      </div>
      <GroupRound
        key={index}
        material={material}
        mode="mixed"
        onDone={(r) => {
          setDone((d) => [...d, r]);
          setIndex((i) => i + 1);
          window.scrollTo({ top: 0 });
        }}
      >
        <p className="rounded-lg bg-surface-2 px-4 py-3 text-sm text-muted">
          First decide which question type this is and which strategy fits, then answer.
        </p>
      </GroupRound>
    </div>
  );
}
