"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { saveMockAction, submitMockAction } from "@/app/mock/actions";
import { PassageReader } from "@/components/practice/passage-reader";
import { QuestionGroupPractice } from "@/components/practice/question-inputs";
import type { MockPassage } from "@/db/mock";
import { isAnswered } from "@/lib/practice/grading";
import type { ItemResponse } from "@/lib/practice/types";

type Timing = { perQuestionMs: Record<number, number>; perPassageMs: Record<string, number> };

const SAVE_DELAY_MS = 1200;
const MAX_GAP_MS = 5 * 60 * 1000;

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * The 60-minute mock test (feature 17): 3 passages, questions 1–40, highlight and note tools,
 * a question navigator and autosave. The deadline comes from the server, so reloading keeps the
 * same end time; at 0:00 the answers are submitted automatically.
 */
export function MockExam({
  id,
  passages,
  deadlineAt,
  serverNow,
  initialResponses,
  initialTiming,
}: {
  id: number;
  passages: MockPassage[];
  deadlineAt: number;
  serverNow: number;
  initialResponses: Record<number, ItemResponse>;
  initialTiming: Timing;
}) {
  const [tab, setTab] = useState(0);
  const [responses, setResponses] = useState(initialResponses);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(serverNow);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const timing = useRef<Timing>(initialTiming);
  const skew = useRef(0);
  const lastAction = useRef(0);
  const tabSince = useRef(0);
  const submitted = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const numbers = useMemo(
    () =>
      passages.flatMap((p, pi) =>
        p.questionGroups.flatMap((g) => g.items.flatMap((i) => Array.from({ length: g.type === "multiple_choice" ? g.selectCount : 1 }, (_, k) => ({ n: i.number + k, first: i.number, pi })))),
      ),
    [passages],
  );
  const answered = (n: number) => isAnswered(responses[n]);
  // Counted per question (1–40), like the navigator: a "choose TWO" item is two questions.
  const answeredCount = numbers.filter((x) => answered(x.first)).length;
  const itemCount = numbers.length;
  // now is already corrected to the server clock (see the ticker below).
  const remaining = deadlineAt - now;

  // Clock: corrected for the difference between this browser and the server.
  useEffect(() => {
    skew.current = serverNow - Date.now();
    lastAction.current = Date.now();
    tabSince.current = Date.now();
    const tick = () => setNow(Date.now() + skew.current);
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [serverNow]);

  const creditTab = useCallback(() => {
    const t = Date.now();
    const slug = passages[tab].slug;
    timing.current.perPassageMs[slug] = (timing.current.perPassageMs[slug] ?? 0) + (t - tabSince.current);
    tabSince.current = t;
  }, [passages, tab]);

  const save = useCallback(
    (next: Record<number, ItemResponse>) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      setSaveState("saving");
      saveTimer.current = setTimeout(async () => {
        try {
          creditTab();
          await saveMockAction({ id, responses: next, timing: timing.current });
          setSaveState("saved");
        } catch {
          setSaveState("error");
        }
      }, SAVE_DELAY_MS);
    },
    [id, creditTab],
  );

  const onAnswer = (n: number, v: ItemResponse) => {
    const t = Date.now();
    timing.current.perQuestionMs[n] = (timing.current.perQuestionMs[n] ?? 0) + Math.min(t - lastAction.current, MAX_GAP_MS);
    lastAction.current = t;
    setConfirm(false);
    setResponses((r) => {
      const next = { ...r, [n]: v };
      save(next);
      return next;
    });
  };

  const submit = useCallback(
    (auto: boolean) => {
      if (submitted.current) return;
      submitted.current = true;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      creditTab();
      startTransition(async () => {
        try {
          await submitMockAction({ id, responses, timing: timing.current, auto });
          router.refresh();
        } catch {
          submitted.current = false;
          setError("Could not submit. Check your connection: your answers are saved, try again.");
        }
      });
    },
    [id, responses, creditTab, router],
  );

  // Time is up: submit automatically.
  useEffect(() => {
    if (remaining <= 0 && !submitted.current) submit(true);
  }, [remaining, submit]);

  const goTo = (pi: number, n?: number) => {
    if (pi !== tab) {
      creditTab();
      setTab(pi);
    }
    if (n !== undefined)
      requestAnimationFrame(() => document.querySelector(`[data-mock-passage="${pi}"] [data-question="${n}"]`)?.scrollIntoView({ block: "center" }));
  };

  const p = passages[tab];
  const unanswered = itemCount - answeredCount;
  const low = remaining < 10 * 60 * 1000;

  return (
    <div className="mx-auto max-w-[90rem] px-4 pb-16" data-testid="mock-exam">
      <div className="sticky top-16 z-30 -mx-4 mb-6 border-b border-line bg-bg px-4 py-2 sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className={`font-mono text-lg font-semibold tabular-nums ${low ? "text-danger" : "text-ink"}`} data-testid="mock-timer" aria-label="Time remaining">
            {clock(remaining)}
          </span>
          <div className="flex gap-1" role="tablist" aria-label="Passages">
            {passages.map((x, pi) => (
              <button
                key={x.slug}
                type="button"
                role="tab"
                aria-selected={pi === tab}
                onClick={() => goTo(pi)}
                className={`rounded-md px-3 py-1 text-sm ${pi === tab ? "bg-accent text-surface" : "border border-line text-ink hover:border-accent"}`}
              >
                Passage {pi + 1}
              </button>
            ))}
          </div>
          <span className="text-sm text-muted" data-testid="mock-answered">
            {answeredCount}/{itemCount} answered
          </span>
          <span className={`text-xs text-muted ${saveState === "error" ? "" : "max-sm:sr-only"}`} data-testid="mock-save-state">
            {saveState === "saving" ? "Saving…" : saveState === "error" ? "Not saved: retrying on the next answer" : "All answers saved"}
          </span>
          <div className="ml-auto flex items-center gap-2">
            {error && <span className="text-sm text-danger">{error}</span>}
            <button
              type="button"
              onClick={() => (unanswered > 0 && !confirm ? setConfirm(true) : submit(false))}
              disabled={pending}
              className="rounded-lg bg-accent px-4 py-1.5 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
            >
              {pending ? "Submitting…" : confirm ? `Submit with ${unanswered} unanswered` : "Submit test"}
            </button>
          </div>
        </div>
        {/* Question navigator */}
        <nav className="mt-2 flex gap-1 overflow-x-auto pb-1 sm:flex-wrap sm:pb-0" aria-label="Question navigator" data-testid="mock-navigator">
          {numbers.map((x) => (
            <button
              key={x.n}
              type="button"
              onClick={() => goTo(x.pi, x.first)}
              aria-label={`Question ${x.n}${answered(x.first) ? ", answered" : ""}`}
              className={`h-8 w-8 shrink-0 rounded-md text-xs tabular-nums ${
                answered(x.first) ? "bg-accent text-surface" : x.pi === tab ? "border border-accent text-ink" : "border border-line text-muted"
              }`}
            >
              {x.n}
            </button>
          ))}
        </nav>
      </div>

      <div className="grid gap-6 lg:grid-cols-2" data-mock-passage={tab}>
        <PassageReader
          key={p.slug}
          slug={p.slug}
          title={p.title}
          paragraphs={p.paragraphs}
          activeEvidence={null}
          wordLookup={false}
          meta={
            <span className="text-muted">
              Passage {tab + 1} · Questions {p.offset + 1}–{p.offset + p.marks}
            </span>
          }
        />
        <div className="space-y-4" data-slug={p.slug} data-offset={p.offset}>
          {p.questionGroups.map((g) => (
            <QuestionGroupPractice
              key={g.items[0].number}
              group={g}
              paragraphLabels={p.paragraphs.map((x) => x.label)}
              responses={responses}
              confidence={{}}
              results={null}
              activeEvidence={null}
              onAnswer={onAnswer}
              onToggleEvidence={() => {}}
            />
          ))}
          <div className="flex gap-3">
            {tab > 0 && (
              <button type="button" onClick={() => goTo(tab - 1)} className="rounded-lg border border-line px-4 py-2 text-sm text-ink hover:border-accent">
                ← Passage {tab}
              </button>
            )}
            {tab < passages.length - 1 && (
              <button type="button" onClick={() => goTo(tab + 1)} className="rounded-lg border border-line px-4 py-2 text-sm text-ink hover:border-accent">
                Passage {tab + 2} →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
