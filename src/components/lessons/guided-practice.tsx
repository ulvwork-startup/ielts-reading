"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { checkItemAction, completeGuidedAction, hintAction, type CheckedItem } from "@/app/lessons/actions";
import { PassageReader } from "@/components/practice/passage-reader";
import { QuestionGroupPractice } from "@/components/practice/question-inputs";
import type { GroupMaterial, Hint } from "@/db/lessons";
import { isJudgementType, missingJustifications } from "@/lib/lessons/not-given";
import { isAnswered } from "@/lib/practice/grading";
import type { Confidence, ItemResponse } from "@/lib/practice/types";
import { JudgementNote, NotGivenJustification } from "./justification";

/**
 * Stage 2: guided practice. The learner answers one question at a time, can ask for two levels
 * of hints (where to look, then the key sentence), and gets feedback immediately after each item.
 */
export function GuidedPractice({ material, onDone }: { material: GroupMaterial; onDone: () => void }) {
  const { passage, group } = material;
  const numbers = useMemo(() => group.items.map((i) => i.number), [group]);
  const [responses, setResponses] = useState<Record<number, ItemResponse>>({});
  const [confidence, setConfidence] = useState<Record<number, Confidence>>({});
  const [justifications, setJustifications] = useState<Record<number, string>>({});
  const [hints, setHints] = useState<Record<number, Hint>>({});
  const [results, setResults] = useState<Map<number, CheckedItem>>(new Map());
  const [activeEvidence, setActiveEvidence] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [pending, startTransition] = useTransition();
  const attemptId = useRef<number | undefined>(undefined);
  const startedAt = useRef(0);

  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  const judgement = isJudgementType(group.type);
  const allChecked = numbers.every((n) => results.has(n));

  const askHint = (n: number) =>
    startTransition(async () => {
      const level = hints[n] ? 2 : 1;
      const hint = await hintAction({ slug: passage.slug, number: n, level });
      setHints((h) => ({ ...h, [n]: hint }));
    });

  const check = (n: number) => {
    if (!isAnswered(responses[n])) return setErrors((e) => ({ ...e, [n]: "Answer first, or ask for a hint." }));
    if (missingJustifications(group.type, responses, justifications, [n]).length)
      return setErrors((e) => ({ ...e, [n]: "Explain why it is NOT GIVEN first." }));
    setErrors((e) => ({ ...e, [n]: "" }));
    startTransition(async () => {
      try {
        const { attemptId: id, result } = await checkItemAction({
          slug: passage.slug,
          number: n,
          response: responses[n],
          confidence: confidence[n],
          justification: justifications[n],
          attemptId: attemptId.current,
          startedAt: startedAt.current || Date.now(),
        });
        attemptId.current = id;
        setResults((r) => new Map(r).set(n, result));
      } catch {
        setErrors((e) => ({ ...e, [n]: "Could not check. Try again." }));
      }
    });
  };

  // Level-2 hints and checked answers both highlight evidence in the passage.
  const hintEvidence = activeEvidence !== null && hints[activeEvidence]?.quote ? hints[activeEvidence] : null;
  const resultEvidence = activeEvidence !== null ? results.get(activeEvidence) : undefined;
  const highlighted = resultEvidence
    ? { number: resultEvidence.number, evidence: resultEvidence.evidence }
    : hintEvidence?.quote
      ? { number: activeEvidence!, evidence: [{ paragraph: hintEvidence.paragraph!, quote: hintEvidence.quote }] }
      : null;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <PassageReader
        slug={passage.slug}
        title={passage.title}
        paragraphs={passage.paragraphs}
        activeEvidence={highlighted}
        meta={
          <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent-strong">
            Guided practice · Band {passage.difficulty.toFixed(1)}
          </span>
        }
      />
      <div className="space-y-4" data-slug={passage.slug}>
        <p className="rounded-lg bg-surface-2 px-4 py-3 text-sm text-muted">
          Answer one question at a time and press <strong className="text-ink">Check</strong>. Stuck? A hint first
          tells you where to look, then shows the key sentence.
        </p>
        <QuestionGroupPractice
          group={group}
          tutorSlug={passage.slug}
          paragraphLabels={passage.paragraphs.map((p) => p.label)}
          responses={responses}
          confidence={confidence}
          results={results}
          activeEvidence={activeEvidence}
          onAnswer={(n, v) => setResponses((r) => ({ ...r, [n]: v }))}
          onConfidence={(n, v) => setConfidence((c) => ({ ...c, [n]: v }))}
          onToggleEvidence={(n) => setActiveEvidence((cur) => (cur === n ? null : n))}
          itemExtras={(n) => {
            const r = results.get(n);
            return (
              <div className="mt-1">
                {judgement && !r && responses[n] === "NOT_GIVEN" && (
                  <NotGivenJustification
                    n={n}
                    value={justifications[n] ?? ""}
                    onChange={(v) => setJustifications((j) => ({ ...j, [n]: v }))}
                    required
                    disabled={false}
                  />
                )}
                {r?.judgementFeedback && <JudgementNote text={r.judgementFeedback} />}
                {!r && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => check(n)}
                      disabled={pending}
                      className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
                    >
                      Check {n}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        askHint(n);
                        setActiveEvidence(n);
                      }}
                      disabled={pending || hints[n]?.level === 2}
                      className="rounded-md border border-line px-3 py-1 text-xs text-muted hover:border-accent hover:text-accent disabled:opacity-50"
                    >
                      {hints[n] ? "Show the key sentence" : "Hint"}
                    </button>
                    {errors[n] && <span className="text-xs text-danger">{errors[n]}</span>}
                  </div>
                )}
                {!r && hints[n] && (
                  <p className="mt-1.5 text-xs text-accent-strong" data-testid={`hint-${n}`}>
                    💡 {hints[n].message}
                    {hints[n].quote && <span className="mt-0.5 block font-reading text-sm text-ink">“{hints[n].quote}”</span>}
                  </p>
                )}
              </div>
            );
          }}
        />
        {allChecked && (
          <div className="rounded-xl border border-accent/40 bg-surface p-4">
            <p className="text-ink">
              Guided practice done: {[...results.values()].filter((r) => r.correct).length}/{numbers.length} correct.
              Next, try a new set on your own, without hints.
            </p>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  await completeGuidedAction(group.type);
                  onDone();
                })
              }
              className="mt-3 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong"
            >
              Start independent practice
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
