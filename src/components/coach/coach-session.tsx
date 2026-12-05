"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";
import {
  checkPracticeAction,
  checkReviewAction,
  continueAction,
  finishCardsAction,
  startTodayAction,
  submitTimedAction,
} from "@/app/today/actions";
import { JudgementNote, NotGivenJustification } from "@/components/lessons/justification";
import { WorkedExample } from "@/components/lessons/worked-example";
import { PassageReader } from "@/components/practice/passage-reader";
import { PracticeSession } from "@/components/practice/practice-session";
import { QuestionGroupPractice } from "@/components/practice/question-inputs";
import { ReviewSession } from "@/components/vocab/review-session";
import type { CoachChecked, SessionView } from "@/db/coach";
import type { GroupMaterial } from "@/db/lessons";
import { DOWN_AT, pct, UP_AT, type Stage } from "@/lib/coach/coach";
import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";
import { isJudgementType, missingJustifications } from "@/lib/lessons/not-given";
import { isAnswered } from "@/lib/practice/grading";
import type { Confidence, ItemResponse } from "@/lib/practice/types";

const STAGE_LABELS: Record<Stage, string> = {
  diagnose: "Diagnose",
  teach: "Learn from a mistake",
  practice: "Targeted practice",
  transfer: "Timed passage",
  review: "Review",
  summary: "Summary",
  checkpoint: "Checkpoint",
};

const primary = "inline-flex h-11 items-center justify-center rounded-xl bg-accent px-5 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60";

/**
 * Today's coached session (feature 25): diagnose → learn from your own mistake → targeted practice
 * just above your level → timed transfer passage → retrieval review → honest summary.
 * Every step is stored on the server; this screen only renders the view it returns.
 */
export function CoachSession({ initial }: { initial: SessionView }) {
  const [view, setView] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const top = useRef<HTMLDivElement>(null);

  const go = (next: SessionView) => {
    setView(next);
    setError(null);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const run = (fn: () => Promise<SessionView>) =>
    startTransition(async () => {
      try {
        go(await fn());
      } catch {
        setError("Something went wrong. Reload the page: your session is saved.");
      }
    });

  return (
    <div ref={top} className="scroll-mt-4" data-testid="coach-session" data-stage={view.stage} data-kind={view.kind}>
      <StageBar view={view} />
      {error && <p className="mx-auto mb-3 max-w-6xl px-4 text-sm text-danger">{error}</p>}
      {view.stage === "diagnose" && <Diagnose view={view} pending={pending} onStart={() => run(() => continueAction({ id: view.id, from: "diagnose" }))} />}
      {view.stage === "teach" && <Teach view={view} pending={pending} onDone={() => run(() => continueAction({ id: view.id, from: "teach" }))} />}
      {view.stage === "practice" && view.practice && (
        <Practice key={`${view.id}-${view.practice.round}`} view={view} onNext={go} />
      )}
      {(view.stage === "transfer" || view.stage === "checkpoint") && view.timed && (
        <Timed key={`${view.id}-${view.stage}`} view={view} onNext={go} />
      )}
      {view.stage === "review" && view.review && <Review view={view} onNext={go} />}
      {view.stage === "summary" && view.summary && <Summary view={view} />}
    </div>
  );
}

function StageBar({ view }: { view: SessionView }) {
  const current = view.stages.indexOf(view.stage);
  return (
    <div className="mx-auto max-w-6xl px-4 pb-6 sm:px-6">
      <p className="text-sm text-muted">{view.kind === "checkpoint" ? "Weekly checkpoint" : "Today's coached session"}</p>
      {view.target && (
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink sm:text-4xl" data-testid="coach-target" data-type={view.target.type}>
          Focus: {view.target.label}
        </h1>
      )}
      <ol className="mt-5 flex gap-1.5" aria-label="Session steps">
        {view.stages.map((s, i) => (
          <li key={s} aria-current={i === current ? "step" : undefined} className="min-w-0 flex-1">
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              {i <= current && <div className={`h-full rounded-full bg-accent ${i === current ? "fill-in" : ""}`} />}
            </div>
            <p
              className={`mt-2 truncate text-xs ${i === current ? "font-medium text-ink" : i < current ? "text-muted" : "text-muted/70"} ${
                i === current ? "" : "max-sm:sr-only"
              }`}
            >
              {i < current && <span className="sr-only">Done: </span>}
              {STAGE_LABELS[s]}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------- 1. Diagnose ----------

function Diagnose({ view, pending, onStart }: { view: SessionView; pending: boolean; onStart: () => void }) {
  if (view.kind === "checkpoint")
    return (
      <section className="mx-auto max-w-3xl px-4 sm:px-6" data-testid="diagnose">
        <div className="rise rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <h2 className="font-semibold text-ink">One timed passage, 20 minutes</h2>
          <p className="mt-2 text-ink">
            Once a week the coach checks whether your practice carries over to a full exam-style passage at your level: all question types,
            no hints, and the tutor only after you submit. The time limit is real: answers are submitted at 20:00.
          </p>
          {view.checkpointNote && <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-sm text-ink">{view.checkpointNote}</p>}
          <button type="button" onClick={onStart} disabled={pending} className={`mt-5 ${primary}`}>
            Start the checkpoint
          </button>
        </div>
      </section>
    );

  const t = view.target!;
  const before = view.before.total ? `${view.before.correct}/${view.before.total} (${pct(view.before.correct / view.before.total)})` : "no answers yet";
  const steps = [
    ["Learn from your mistake", "One of your own wrong answers on this type, solved step by step (2–3 min)."],
    ["Targeted practice", `Only ${t.label}, a little above your level, feedback after every answer.`],
    ["Timed passage", "A full passage under exam timing, to see if it carries over."],
    ["Review and result", "Words and mistakes that are due, then your measured result."],
  ];
  return (
    <section className="mx-auto grid max-w-6xl items-start gap-6 px-4 sm:px-6 lg:grid-cols-[1.2fr_1fr]" data-testid="diagnose">
      <div className="rise rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <p className="text-sm font-medium text-muted">Why this focus</p>
        <p className="mt-2 text-xl font-medium leading-snug tracking-tight text-ink sm:text-2xl" data-testid="coach-reason">
          {t.message}
        </p>
        {t.planChange && (
          <p className="mt-4 rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-strong" data-testid="plan-change">
            {view.checkpointNote ? `${view.checkpointNote} ` : ""}
            {t.planChange}
          </p>
        )}
        <dl className="mt-6 grid grid-cols-2 divide-x divide-line border-t border-line pt-5">
          <div className="pr-4">
            <dt className="text-sm text-muted">Your last answers on this type</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums text-ink" data-testid="coach-before">
              {before}
            </dd>
          </div>
          <div className="pl-4">
            <dt className="text-sm text-muted">Mastery on your skill map</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums text-ink">{view.masteryBefore === null ? "not measured yet" : pct(view.masteryBefore)}</dd>
          </div>
        </dl>
      </div>
      <div className="rise flex flex-col rounded-2xl border border-line bg-surface p-6 sm:p-8" style={{ ["--i" as string]: 1 }}>
        <h2 className="font-semibold text-ink">Today, about 20–25 minutes</h2>
        <ol className="mt-4 flex-1 space-y-4">
          {steps.map(([title, text], i) => (
            <li key={title} className="flex gap-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold tabular-nums text-ink">{i + 1}</span>
              <div>
                <p className="text-sm font-medium text-ink">{title}</p>
                <p className="mt-0.5 text-sm text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
        {!view.lessonPassed && (
          <p className="mt-4 text-sm text-muted">
            New to this type? The step-by-step lesson is in <Link href="/lessons" className="font-medium text-accent hover:underline">Lessons</Link>.
          </p>
        )}
        <button type="button" onClick={onStart} disabled={pending} className={`mt-6 w-full sm:w-auto sm:self-start ${primary}`}>
          Start
        </button>
      </div>
    </section>
  );
}

// ---------- 2. Teach ----------

function Teach({ view, pending, onDone }: { view: SessionView; pending: boolean; onDone: () => void }) {
  const t = view.teach;
  if (!t) return null;
  if (t.kind === "example")
    return (
      <div className="mx-auto max-w-6xl px-4" data-testid="teach">
        <p className="mb-4 rounded-lg bg-surface-2 px-4 py-3 text-sm text-muted">
          You have no mistakes on this type yet, so here is a solved example first. Study how each answer is found.
        </p>
        <WorkedExample passage={t.passage} group={t.group} onDone={onDone} doneLabel="I've studied it: start targeted practice" />
      </div>
    );
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 lg:grid-cols-2" data-testid="teach">
      <PassageReader
        slug={t.passage.slug}
        title={t.passage.title}
        paragraphs={t.passage.paragraphs}
        activeEvidence={t.evidence.length ? { number: 0, evidence: t.evidence } : null}
        meta={<span className="text-sm font-medium text-accent-strong">Your mistake · Band {t.passage.difficulty.toFixed(1)}</span>}
      />
      <div className="space-y-4">
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <p className="text-sm font-medium text-muted">A question you got wrong</p>
          <p className="mt-1 text-sm text-muted">{t.instructions}</p>
          <p className="mt-2 text-ink">{t.prompt}</p>
          <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <p className="rounded-md border border-danger/40 bg-danger/5 p-2">
              You answered: <strong className="text-ink" data-testid="teach-your-answer">{t.yourAnswer}</strong>
            </p>
            <p className="rounded-md border border-success/40 bg-success/5 p-2">
              Correct: <strong className="text-ink" data-testid="teach-correct">{t.correctAnswer}</strong>
            </p>
          </div>
          <ol className="mt-4 space-y-3">
            <li>
              <p className="text-sm font-medium text-muted">What the text says</p>
              {t.evidence.length ? (
                t.evidence.map((e, i) => (
                  <p key={i} className="mt-1 font-reading text-ink">
                    <span className="mr-1 font-sans text-xs font-semibold text-accent">{e.paragraph}</span>“{e.quote}”
                  </p>
                ))
              ) : (
                <p className="mt-1 text-ink">No sentence confirms or contradicts this exact claim: the text discusses the topic but never says it.</p>
              )}
            </li>
            {t.judgement && (
              <li>
                <p className="text-sm font-medium text-muted">Why your answer was wrong</p>
                <p className="mt-1 text-ink">{t.judgement}</p>
              </li>
            )}
            <li>
              <p className="text-sm font-medium text-muted">The strategy to use today</p>
              <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-ink">
                {t.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </li>
            <li className="text-sm text-muted">💡 {t.tip}</li>
            {t.note && <li className="text-sm text-muted">Your note then: “{t.note}”</li>}
          </ol>
        </section>
        <button type="button" onClick={onDone} disabled={pending} className={primary}>
          Got it: start targeted practice
        </button>
      </div>
    </div>
  );
}

// ---------- 3. Targeted practice ----------

function Practice({ view, onNext }: { view: SessionView; onNext: (v: SessionView) => void }) {
  const p = view.practice!;
  const { passage, group } = p.material;
  const numbers = useMemo(() => group.items.map((i) => i.number), [group]);
  const [responses, setResponses] = useState<Record<number, ItemResponse>>({});
  const [confidence, setConfidence] = useState<Record<number, Confidence>>({});
  const [justifications, setJustifications] = useState<Record<number, string>>({});
  const [results, setResults] = useState<Map<number, CoachChecked>>(() => new Map(p.results.map((r) => [r.number, r])));
  const [explained, setExplained] = useState<Set<number>>(() => new Set(p.explained));
  const [activeEvidence, setActiveEvidence] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [next, setNext] = useState<SessionView | null>(null);
  const [pending, startTransition] = useTransition();
  const judgement = isJudgementType(group.type);

  const check = (n: number) => {
    if (!isAnswered(responses[n])) return setErrors((e) => ({ ...e, [n]: "Answer first." }));
    if (missingJustifications(group.type, responses, justifications, [n]).length)
      return setErrors((e) => ({ ...e, [n]: "Explain why it is NOT GIVEN first." }));
    setErrors((e) => ({ ...e, [n]: "" }));
    startTransition(async () => {
      try {
        const r = await checkPracticeAction({ id: view.id, number: n, response: responses[n], confidence: confidence[n], justification: justifications[n] });
        setResults((m) => new Map(m).set(n, r.result));
        if (r.view.stage !== "practice" || r.view.practice?.round !== p.round) setNext(r.view);
      } catch {
        setErrors((e) => ({ ...e, [n]: "Could not check. Try again." }));
      }
    });
  };

  const done = numbers.every((n) => results.has(n));
  const items = [...results.values()];
  const score = items.reduce((s, i) => s + i.marksAwarded, 0);
  const max = items.reduce((s, i) => s + i.maxMarks, 0);
  const acc = max ? score / max : 0;
  const evidence = activeEvidence !== null ? results.get(activeEvidence) : undefined;
  const wrongUnexplained = items.filter((i) => !i.correct && !explained.has(i.number)).length;

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 lg:grid-cols-2">
      <PassageReader
        slug={passage.slug}
        title={passage.title}
        paragraphs={passage.paragraphs}
        activeEvidence={evidence ? { number: evidence.number, evidence: evidence.evidence } : null}
        meta={
          <span className="text-sm font-medium text-accent-strong" data-testid="practice-band">
            Set {p.round} of {p.rounds} · Band {p.band.toFixed(1)}
          </span>
        }
      />
      <div className="space-y-4" data-slug={passage.slug} data-testid="practice" data-round={p.round} data-band={p.band}>
        <p className="rounded-lg bg-surface-2 px-4 py-3 text-sm text-muted">
          Only {view.target?.label}. Answer one question at a time and press <strong className="text-ink">Check</strong>. After a wrong
          answer, explain it yourself first; then the tutor can help. Aim for {Math.round(DOWN_AT * 100)}–{Math.round(UP_AT * 100)}%: the next set
          gets harder if this is too easy, easier if it is too hard.
        </p>
        <QuestionGroupPractice
          group={group}
          tutorSlug={passage.slug}
          tutorFor={(n) => {
            const r = results.get(n);
            return !!r && (r.correct || explained.has(n));
          }}
          onReflected={(n) => setExplained((s) => new Set(s).add(n))}
          paragraphLabels={passage.paragraphs.map((x) => x.label)}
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
                  <NotGivenJustification n={n} value={justifications[n] ?? ""} onChange={(v) => setJustifications((j) => ({ ...j, [n]: v }))} required disabled={false} />
                )}
                {r?.judgementFeedback && <JudgementNote text={r.judgementFeedback} />}
                {!r && (
                  <div className="mt-2 flex items-center gap-2">
                    <button type="button" onClick={() => check(n)} disabled={pending} className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-surface hover:bg-accent-strong disabled:opacity-60">
                      Check {n}
                    </button>
                    {errors[n] && <span className="text-xs text-danger">{errors[n]}</span>}
                  </div>
                )}
              </div>
            );
          }}
        />
        {done && next && (
          <div className="rounded-xl border border-accent/40 bg-surface p-4" data-testid="round-done">
            <p className="text-ink">
              Set {p.round}: <strong>{score}/{max}</strong> ({pct(acc)}).{" "}
              {next.stage === "practice" && next.practice ? (
                <>
                  {next.practice.aim > p.band
                    ? `Above ${Math.round(UP_AT * 100)}%: the next set aims higher, at Band ${next.practice.aim.toFixed(1)}.`
                    : next.practice.aim < p.band
                      ? `Below ${Math.round(DOWN_AT * 100)}%: the next set aims a step lower, at Band ${next.practice.aim.toFixed(1)}.`
                      : `In the target range: the next set stays at Band ${next.practice.aim.toFixed(1)}.`}
                  {next.practice.band !== next.practice.aim && ` (The closest set of this type in the bank is Band ${next.practice.band.toFixed(1)}.)`}
                </>
              ) : (
                "Next: a timed full passage, to see whether this carries over to exam conditions."
              )}
            </p>
            {wrongUnexplained > 0 && <p className="mt-1 text-sm text-muted">Explain your wrong answers above before you go on.</p>}
            <button type="button" onClick={() => onNext(next)} disabled={wrongUnexplained > 0} className={`mt-3 ${primary}`}>
              Continue
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- 4. Transfer passage / weekly checkpoint ----------

function Timed({ view, onNext }: { view: SessionView; onNext: (v: SessionView) => void }) {
  const t = view.timed!;
  const nextView = useRef<SessionView | null>(null);
  const checkpoint = view.stage === "checkpoint";
  return (
    <div data-testid="timed" data-passage={t.passage.slug}>
      <p className="mx-auto mb-2 max-w-6xl px-4 text-sm text-muted">
        {checkpoint
          ? "Weekly checkpoint: answer everything you can in 20 minutes. No hints; the tutor opens after you submit."
          : `Timed passage at your level. It includes ${view.target?.label} questions: use today's strategy under exam conditions. The tutor opens after you submit.`}
      </p>
      <PracticeSession
        passage={t.passage}
        coach={{
          label: checkpoint ? "Weekly checkpoint" : "Timed passage",
          startedAt: t.startedAt,
          timeLimitMs: t.limitMs,
          tutor: "after",
          continueLabel: checkpoint ? "See the result" : "Continue to review",
          submit: async (payload) => {
            const r = await submitTimedAction({ id: view.id, ...payload });
            nextView.current = r.view;
            return r.result;
          },
          onContinue: () => nextView.current && onNext(nextView.current),
        }}
      />
    </div>
  );
}

// ---------- 5. Review ----------

function Review({ view, onNext }: { view: SessionView; onNext: (v: SessionView) => void }) {
  const r = view.review!;
  const [pending, startTransition] = useTransition();
  const [index, setIndex] = useState(() => {
    const i = r.mistakes.findIndex((m) => !m.result);
    return i === -1 ? r.mistakes.length : i;
  });
  const cardsLeft = r.cards.length > 0;
  const finish = () => startTransition(async () => onNext(await continueAction({ id: view.id, from: "review" })));

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4" data-testid="review">
      <p className="rounded-lg bg-surface-2 px-4 py-3 text-sm text-muted">
        Retrieval practice: words you met in your passages and questions you got wrong earlier. Recall first, then check.
      </p>
      {cardsLeft ? (
        <div className="mx-auto max-w-2xl">
          <h2 className="mb-2 font-semibold text-ink">Words due ({r.cards.length})</h2>
          <ReviewSession
            cards={r.cards}
            dueTotal={r.cards.length}
            onDone={() => startTransition(async () => onNext(await finishCardsAction({ id: view.id })))}
          />
        </div>
      ) : index < r.mistakes.length ? (
        <div>
          <h2 className="mb-2 font-semibold text-ink">
            Mistake {index + 1} of {r.mistakes.length}: answer it again
          </h2>
          <MistakeRetry key={index} id={view.id} item={r.mistakes[index]} onNext={() => setIndex((i) => i + 1)} />
        </div>
      ) : (
        <div className="mx-auto max-w-2xl rounded-xl border border-accent/40 bg-surface p-5">
          <p className="text-ink">Review done.</p>
          <button type="button" onClick={finish} disabled={pending} className={`mt-3 ${primary}`}>
            See today&apos;s result
          </button>
        </div>
      )}
      {(cardsLeft || index < r.mistakes.length) && (
        <button type="button" onClick={finish} disabled={pending} className="text-sm text-muted hover:text-accent">
          Skip the rest of the review
        </button>
      )}
    </div>
  );
}

function MistakeRetry({ id, item, onNext }: { id: number; item: { material: GroupMaterial; number: number; result: CoachChecked | null }; onNext: () => void }) {
  const { passage, group } = item.material;
  const n = item.number;
  const [response, setResponse] = useState<ItemResponse | undefined>();
  const [why, setWhy] = useState("");
  const [result, setResult] = useState<CoachChecked | null>(item.result);
  const [evidenceOn, setEvidenceOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const judgement = isJudgementType(group.type);

  const check = () => {
    if (!isAnswered(response)) return setError("Answer first.");
    if (missingJustifications(group.type, { [n]: response }, { [n]: why }, [n]).length) return setError("Explain why it is NOT GIVEN first.");
    setError(null);
    startTransition(async () => {
      try {
        setResult((await checkReviewAction({ id, slug: passage.slug, number: n, response: response!, justification: why || undefined })).result);
      } catch {
        setError("Could not check. Try again.");
      }
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <PassageReader
        slug={passage.slug}
        title={passage.title}
        paragraphs={passage.paragraphs}
        activeEvidence={result && evidenceOn ? { number: n, evidence: result.evidence } : null}
        meta={<span className="text-sm font-medium text-accent-strong">Band {passage.difficulty.toFixed(1)}</span>}
      />
      <div className="space-y-3" data-slug={passage.slug}>
        <QuestionGroupPractice
          group={group}
          paragraphLabels={passage.paragraphs.map((p) => p.label)}
          responses={response === undefined ? {} : { [n]: response }}
          confidence={{}}
          results={result ? new Map([[n, result]]) : null}
          activeEvidence={evidenceOn ? n : null}
          onAnswer={(_, v) => setResponse(v)}
          onToggleEvidence={() => setEvidenceOn((v) => !v)}
          itemExtras={() =>
            !result && judgement && response === "NOT_GIVEN" ? (
              <NotGivenJustification n={n} value={why} onChange={setWhy} required disabled={false} />
            ) : result?.judgementFeedback ? (
              <JudgementNote text={result.judgementFeedback} />
            ) : null
          }
        />
        {!result ? (
          <div className="flex items-center gap-3">
            <button type="button" onClick={check} disabled={pending} className={primary}>
              Check
            </button>
            {error && <span className="text-sm text-danger">{error}</span>}
          </div>
        ) : (
          <button type="button" onClick={onNext} className={primary}>
            Next
          </button>
        )}
      </div>
    </div>
  );
}

// ---------- 6. Summary ----------

const VERDICT_TITLES = {
  improved: "Measured progress",
  same: "No real change yet",
  lower: "Lower than before",
  baseline: "First measurement",
  too_few: "Too few answers to judge",
} as const;

function Summary({ view }: { view: SessionView }) {
  const s = view.summary!;
  return (
    <section className="mx-auto max-w-3xl px-4" data-testid="summary">
      <div className="rounded-xl border border-accent/40 bg-surface p-6">
        {s.kind === "daily" && s.session ? (
          <>
            <p className="text-sm font-medium text-muted">Today&apos;s result</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-ink" data-testid="summary-verdict" data-verdict={s.session.verdict}>
              {VERDICT_TITLES[s.session.verdict]}
            </h2>
            <ul className="mt-3 space-y-1.5 text-ink" data-testid="summary-lines">
              {s.session.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              {s.practice.map((r, i) => (
                <div key={i} className="rounded-lg bg-surface-2 p-3">
                  <dt className="text-muted">
                    Practice set {i + 1} · Band {r.band.toFixed(1)}
                  </dt>
                  <dd className="font-semibold text-ink">
                    {r.correct}/{r.total}
                  </dd>
                </div>
              ))}
              {s.transfer && (
                <div className="rounded-lg bg-surface-2 p-3">
                  <dt className="text-muted">Timed passage · Band {s.transfer.band.toFixed(1)}</dt>
                  <dd className="font-semibold text-ink">
                    {s.transfer.correct}/{s.transfer.total}
                  </dd>
                </div>
              )}
            </dl>
          </>
        ) : s.checkpoint ? (
          <>
            <p className="text-sm font-medium text-muted">Weekly checkpoint · Band {s.checkpoint.band.toFixed(1)}</p>
            <h2 className="mt-1 text-3xl font-semibold tracking-tight text-ink" data-testid="checkpoint-score">
              {s.checkpoint.correct}/{s.checkpoint.total}
            </h2>
            <p className="mt-2 text-ink" data-testid="checkpoint-trend" data-plateau={s.checkpoint.plateau}>
              {s.checkpoint.trend}
            </p>
            <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
              {s.checkpoint.byType.map((t) => (
                <li key={t.type} className="flex justify-between rounded bg-surface-2 px-3 py-1.5">
                  <span>{QUESTION_TYPE_LABELS[t.type]}</span>
                  <span className="tabular-nums text-muted">
                    {t.correct}/{t.total}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <p className="mt-4 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent-strong" data-testid="summary-next">
          {s.next}
        </p>
        <p className="mt-3 text-xs text-muted">
          The numbers come only from your stored answers. One session rarely changes much; the weekly checkpoint shows the trend.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/progress" className="rounded-lg border border-line px-4 py-2 text-sm text-ink hover:border-accent">
            See my progress
          </Link>
          <form action={startTodayAction}>
            <button type="submit" className="rounded-lg border border-line px-4 py-2 text-sm text-ink hover:border-accent">
              Start another session
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}

