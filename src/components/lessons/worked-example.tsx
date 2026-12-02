"use client";

import { useState, useTransition } from "react";
import { completeExampleAction } from "@/app/lessons/actions";
import { PassageReader } from "@/components/practice/passage-reader";
import type { Paragraph, QuestionGroup } from "@/lib/content/schema";
import { describeWordLimit } from "@/lib/content/text";
import { isJudgementType, judgementFeedback } from "@/lib/lessons/not-given";
import { itemPrompt } from "@/lib/practice/display";
import { describeCorrectAnswer } from "@/lib/practice/grading";

type ExamplePassage = { slug: string; title: string; topic: string; difficulty: number; paragraphs: Paragraph[] };

/**
 * Stage 1: a fully worked example. Each question is solved step by step and the evidence is
 * highlighted in the passage, so the learner sees the strategy applied before trying it.
 */
export function WorkedExample({
  passage,
  group,
  onDone,
  doneLabel = "I've studied the example: start guided practice",
}: {
  passage: ExamplePassage;
  group: QuestionGroup;
  onDone: () => void;
  doneLabel?: string;
}) {
  const [open, setOpen] = useState<number>(group.items[0].number);
  const [pending, startTransition] = useTransition();
  const item = group.items.find((i) => i.number === open) ?? group.items[0];

  const answer = describeCorrectAnswer(group, item);
  const steps: { label: string; text: string }[] = [
    { label: "Read the question", text: itemPrompt(group, item) },
    item.evidence.length
      ? { label: "Locate", text: `Scan for the topic: it is in paragraph ${item.evidence[0].paragraph}.` }
      : { label: "Locate", text: "Find the part of the text about this topic and read it closely." },
    item.evidence.length
      ? { label: "Compare", text: item.evidence.map((e) => `“${e.quote}”`).join("  ") }
      : { label: "Compare", text: "No sentence confirms or contradicts this exact claim." },
    {
      label: "Answer",
      text: isJudgementType(group.type)
        ? `${answer}. ${judgementFeedback(group.type, answer.replace(" ", "_"), answer.replace(" ", "_")).replace(/^Right\.\s*/, "")}`
        : "wordLimit" in group && group.wordLimit
          ? `${answer} (copied exactly; within ${describeWordLimit(group.wordLimit).toLowerCase()})`
          : answer,
    },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <PassageReader
        slug={passage.slug}
        title={passage.title}
        paragraphs={passage.paragraphs}
        activeEvidence={item.evidence.length ? { number: item.number, evidence: item.evidence } : null}
        meta={
          <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent-strong">
            Worked example · Band {passage.difficulty.toFixed(1)}
          </span>
        }
      />
      <div className="space-y-4">
        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-sm text-muted">{group.instructions}</p>
          <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Example questions">
            {group.items.map((i) => (
              <button
                key={i.number}
                type="button"
                role="tab"
                aria-selected={open === i.number}
                onClick={() => setOpen(i.number)}
                className={`rounded-md px-2.5 py-1 text-sm ${open === i.number ? "bg-accent text-surface" : "border border-line text-muted hover:border-accent"}`}
              >
                Q{i.number}
              </button>
            ))}
          </div>
          <ol className="mt-4 space-y-3" data-testid="worked-steps">
            {steps.map((s, i) => (
              <li key={s.label} className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-strong">
                  {i + 1}
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">{s.label}</p>
                  <p className={s.label === "Compare" ? "font-reading text-ink" : "text-ink"}>{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await completeExampleAction(group.type);
              onDone();
            })
          }
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
        >
          {doneLabel}
        </button>
      </div>
    </div>
  );
}
