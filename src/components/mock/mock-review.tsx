"use client";

import { useState } from "react";
import { PassageReader } from "@/components/practice/passage-reader";
import { QuestionGroupPractice } from "@/components/practice/question-inputs";
import type { MockReviewPassage } from "@/db/mock";

/** After the mock: every question with its answer, the evidence highlighted in the text (feature 11). */
export function MockReview({ passages }: { passages: MockReviewPassage[] }) {
  const [tab, setTab] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const p = passages[tab];
  const results = new Map(p.items.map((i) => [i.number, i]));
  const evidenceFor = active !== null ? results.get(active) : undefined;
  const responses = Object.fromEntries(p.items.map((i) => [i.number, i.response ?? ""]));

  return (
    <section data-testid="mock-review">
      <div className="mb-4 flex flex-wrap gap-1" role="tablist" aria-label="Review passages">
        {passages.map((x, pi) => (
          <button
            key={x.slug}
            type="button"
            role="tab"
            aria-selected={pi === tab}
            onClick={() => {
              setTab(pi);
              setActive(null);
            }}
            className={`rounded-md px-3 py-1 text-sm ${pi === tab ? "bg-accent text-surface" : "border border-line text-ink hover:border-accent"}`}
          >
            Passage {pi + 1} · {x.score}/{x.maxScore}
          </button>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <PassageReader
          key={p.slug}
          slug={p.slug}
          title={p.title}
          paragraphs={p.paragraphs}
          activeEvidence={evidenceFor ? { number: evidenceFor.number, evidence: evidenceFor.evidence } : null}
          meta={<span className="text-muted">Band {p.band.toFixed(1)} · {p.topic}</span>}
        />
        <div className="space-y-4">
          {p.questionGroups.map((g) => (
            <QuestionGroupPractice
              key={g.items[0].number}
              group={g}
              paragraphLabels={p.paragraphs.map((x) => x.label)}
              responses={responses}
              confidence={{}}
              results={results}
              activeEvidence={active}
              onAnswer={() => {}}
              onToggleEvidence={(n) => setActive((cur) => (cur === n ? null : n))}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
