"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { checkScanAction, checkSkimAction, newScanRoundAction, newSkimRoundAction } from "@/app/practice/speed/actions";
import type { ScanPublic, SkimPublic } from "@/db/speed";
import { SCAN_TARGET_SECONDS } from "@/lib/speed/speed";

function useTicker(active: boolean) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

function RoundDone({ label, hits, total, onNew, pending, testId }: { label: string; hits: number; total: number; onNew: () => void; pending: boolean; testId: string }) {
  return (
    <section className="rounded-xl border border-accent/40 bg-surface p-6" data-testid={testId}>
      <p className="font-reading text-2xl font-semibold text-ink">
        {hits}/{total} {label}
      </p>
      <p className="mt-1 text-sm text-muted">Results count towards your skill map.</p>
      <button type="button" onClick={onNew} disabled={pending} className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60">
        {pending ? "Loading…" : "New round"}
      </button>
    </section>
  );
}

/**
 * Skimming (feature 15): a paragraph is shown for a few seconds (about 400 WPM), then hidden;
 * the learner picks its main idea. Trains reading for gist, as in matching-headings questions.
 */
export function SkimDrill({ initial }: { initial: SkimPublic[] }) {
  const [round, setRound] = useState(initial);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<"ready" | "showing" | "choosing" | "checked">("ready");
  const [shownAt, setShownAt] = useState(0);
  const [check, setCheck] = useState<{ correct: boolean; correctIndex: number; choice: number } | null>(null);
  const [hits, setHits] = useState(0);
  const [pending, startTransition] = useTransition();
  const now = useTicker(phase === "showing");
  const d = round[i];
  const left = d ? Math.max(0, d.seconds - Math.floor((now - shownAt) / 1000)) : 0;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- time limit reached: hide the paragraph
    if (phase === "showing" && now - shownAt >= (d?.seconds ?? 0) * 1000) setPhase("choosing");
  }, [phase, now, shownAt, d]);

  if (round.length === 0) return <p className="text-muted">No skimming drills available.</p>;
  if (i >= round.length)
    return (
      <RoundDone
        label="main ideas found"
        hits={hits}
        total={round.length}
        pending={pending}
        testId="skim-done"
        onNew={() =>
          startTransition(async () => {
            setRound(await newSkimRoundAction());
            setI(0);
            setHits(0);
            setPhase("ready");
          })
        }
      />
    );

  const choose = (choice: number) =>
    startTransition(async () => {
      const r = await checkSkimAction({ questionId: d.questionId, seed: d.seed, choice, ms: Date.now() - shownAt });
      setCheck({ ...r, choice });
      if (r.correct) setHits((h) => h + 1);
      setPhase("checked");
    });

  return (
    <section className="rounded-xl border border-line bg-surface p-6" data-testid="skim-drill">
      <div className="mb-3 flex items-center justify-between text-sm text-muted">
        <span>
          {i + 1} / {round.length} · paragraph {d.paragraph} of “{d.title}”
        </span>
        {phase === "showing" && (
          <span className="font-mono tabular-nums text-ink" data-testid="skim-countdown">
            {left} s
          </span>
        )}
      </div>
      {phase === "ready" && (
        <div>
          <p className="text-sm text-ink">You will see one paragraph for {d.seconds} seconds. Read for the main idea only, not the details.</p>
          <button
            type="button"
            onClick={() => {
              setShownAt(Date.now());
              setPhase("showing");
            }}
            className="mt-3 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong"
          >
            Show the paragraph
          </button>
        </div>
      )}
      {phase === "showing" && (
        <div>
          <p className="font-reading text-[17px] leading-relaxed text-ink" data-testid="skim-text">
            {d.text}
          </p>
          <button type="button" onClick={() => setPhase("choosing")} className="mt-3 rounded-lg border border-line px-4 py-2 text-sm text-ink hover:border-accent">
            I have the gist
          </button>
        </div>
      )}
      {(phase === "choosing" || phase === "checked") && (
        <div>
          <p className="text-sm text-ink">Which heading fits the paragraph best?</p>
          <ul className="mt-2 space-y-2">
            {d.options.map((o, k) => {
              const state = phase !== "checked" || !check ? "idle" : k === check.correctIndex ? "right" : k === check.choice ? "wrong" : "idle";
              return (
                <li key={k}>
                  <button
                    type="button"
                    disabled={phase === "checked" || pending}
                    onClick={() => choose(k)}
                    data-option={k}
                    className={`w-full rounded-lg border p-3 text-left text-sm ${
                      state === "right" ? "border-success bg-success/10" : state === "wrong" ? "border-danger bg-danger/10" : "border-line hover:border-accent"
                    } text-ink`}
                  >
                    {o}
                  </button>
                </li>
              );
            })}
          </ul>
          {phase === "checked" && check && (
            <div className="mt-3 flex items-center gap-3">
              <span className={check.correct ? "text-sm font-medium text-success" : "text-sm font-medium text-danger"} data-testid="skim-feedback">
                {check.correct ? "Right: that is the main idea." : "Not quite: look for what the whole paragraph is about, not one detail in it."}
              </span>
              <button
                type="button"
                onClick={() => {
                  setI((x) => x + 1);
                  setCheck(null);
                  setPhase("ready");
                }}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * Scanning (feature 15): find WHERE a detail is, as fast as possible. The learner clicks the
 * paragraph; time to the right paragraph is recorded against a 30-second target.
 */
export function ScanDrill({ initial }: { initial: ScanPublic[] }) {
  const [round, setRound] = useState(initial);
  const [i, setI] = useState(0);
  const [started, setStarted] = useState(0);
  const [check, setCheck] = useState<{ correct: boolean; correctParagraph: string; ms: number; picked: string } | null>(null);
  const [hits, setHits] = useState(0);
  const [pending, startTransition] = useTransition();
  const now = useTicker(started > 0 && !check);
  const topRef = useRef<HTMLDivElement>(null);
  const d = round[i];

  if (round.length === 0) return <p className="text-muted">No scanning drills available.</p>;
  if (i >= round.length)
    return (
      <RoundDone
        label="details located"
        hits={hits}
        total={round.length}
        pending={pending}
        testId="scan-done"
        onNew={() =>
          startTransition(async () => {
            setRound(await newScanRoundAction());
            setI(0);
            setHits(0);
            setStarted(0);
          })
        }
      />
    );

  const pick = (paragraph: string) => {
    if (check || pending || !started) return;
    startTransition(async () => {
      const ms = Date.now() - started;
      const r = await checkScanAction({ questionId: d.questionId, paragraph, ms });
      setCheck({ ...r, ms, picked: paragraph });
      if (r.correct) setHits((h) => h + 1);
    });
  };

  return (
    <section ref={topRef} className="rounded-xl border border-line bg-surface p-6" data-testid="scan-drill">
      <div className="mb-3 flex items-center justify-between text-sm text-muted">
        <span>
          {i + 1} / {round.length} · “{d.title}”
        </span>
        {started > 0 && (
          <span className={`font-mono tabular-nums ${!check && now - started > SCAN_TARGET_SECONDS * 1000 ? "text-danger" : "text-ink"}`}>
            {Math.floor(((check ? check.ms : now - started) || 0) / 1000)} s / {SCAN_TARGET_SECONDS} s
          </span>
        )}
      </div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted">Find the paragraph with this information</p>
      <p className="mt-1 rounded-lg bg-surface-2 p-3 font-reading text-lg text-ink" data-testid="scan-prompt">
        {d.prompt}
      </p>
      {!started ? (
        <button type="button" onClick={() => setStarted(Date.now())} className="mt-3 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong">
          Start scanning
        </button>
      ) : (
        <>
          <p className="mt-3 text-sm text-ink">Look for names, numbers and key words; do not read every sentence. Click the paragraph.</p>
          <ol className="mt-2 space-y-2">
            {d.paragraphs.map((p) => {
              const state = !check ? "idle" : p.label === check.correctParagraph ? "right" : p.label === check.picked ? "wrong" : "idle";
              return (
                <li key={p.label}>
                  <button
                    type="button"
                    onClick={() => pick(p.label)}
                    disabled={!!check}
                    data-paragraph={p.label}
                    className={`flex w-full gap-3 rounded-lg border p-3 text-left font-reading text-[15px] leading-relaxed text-ink ${
                      state === "right" ? "border-success bg-success/10" : state === "wrong" ? "border-danger bg-danger/10" : "border-line hover:border-accent"
                    }`}
                  >
                    <span className="font-sans text-sm font-bold text-accent">{p.label}</span>
                    <span>{p.text}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </>
      )}
      {check && (
        <div className="sticky bottom-2 mt-3 flex items-center gap-3 rounded-lg border border-line bg-surface p-3 shadow">
          <span className={check.correct ? "text-sm font-medium text-success" : "text-sm font-medium text-danger"} data-testid="scan-feedback">
            {check.correct ? `Found in ${Math.round(check.ms / 1000)} s.` : `It is in paragraph ${check.correctParagraph}.`}
          </span>
          <button
            type="button"
            onClick={() => {
              setI((x) => x + 1);
              setCheck(null);
              setStarted(0);
              topRef.current?.scrollIntoView();
            }}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong"
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
