"use client";

import { useState } from "react";

/**
 * The hero: one real True / False / Not Given exercise. The visitor answers and the highlighter does what the
 * app does all day: it marks the sentence that proves the answer. For NOT GIVEN it runs over the whole text and
 * lifts again, because there is nothing to mark. Sample text written for this page, not a question from the bank.
 */
const OPTIONS = ["TRUE", "FALSE", "NOT GIVEN"] as const;
type Option = (typeof OPTIONS)[number];

const TEXT = [
  { id: "open", text: "The harbour library opened in 1911 with money collected by dock workers. " },
  { id: "early", text: "For its first ten years " },
  { id: "members", text: "it lent books only to members of the union" },
  { id: "then", text: ". The doors were opened to everyone in 1922, although " },
  { id: "women", text: "women could already borrow through a relative’s card" },
  { id: "end", text: "." },
] as const;

const QUESTIONS: { claim: string; answer: Option; evidence: string | null; why: Record<Option, string> }[] = [
  {
    claim: "In its early years, anyone in the city could borrow books.",
    answer: "FALSE",
    evidence: "members",
    why: {
      TRUE: "The text limits it: “only to members of the union”. That contradicts “anyone”.",
      FALSE: "“Only to members of the union” contradicts “anyone”.",
      "NOT GIVEN": "The text does answer this: “only to members”. A contradiction is FALSE; silence is NOT GIVEN.",
    },
  },
  {
    claim: "The building was designed by a local architect.",
    answer: "NOT GIVEN",
    evidence: null,
    why: {
      TRUE: "It sounds likely, but no sentence mentions an architect.",
      FALSE: "Nothing contradicts it either. No sentence mentions an architect.",
      "NOT GIVEN": "The pen went through every line and found no architect.",
    },
  },
  {
    claim: "Some women read the library’s books before 1922.",
    answer: "TRUE",
    evidence: "women",
    why: {
      TRUE: "“Could already borrow” means before the doors opened to everyone in 1922.",
      FALSE: "Look at “already”: women could borrow before 1922, on a relative’s card.",
      "NOT GIVEN": "It is there in other words: “could already borrow through a relative’s card”.",
    },
  },
];

export function EvidenceDemo() {
  const [n, setN] = useState(0);
  const [given, setGiven] = useState<Option | null>(null);
  const q = QUESTIONS[n];
  const right = given === q.answer;
  const scanning = given !== null && q.evidence === null;

  return (
    <section aria-label="Try a question" className="border-t-2 border-ink bg-paper" data-testid="evidence-demo">
      <p className="px-5 pt-5 font-reading text-[1.1875rem] leading-[1.75] text-ink sm:px-8 sm:pt-7 sm:text-[1.3125rem]">
        {TEXT.map((s, i) =>
          given && s.id === q.evidence ? (
            <mark key={`${n}-${s.id}`} className="evidence-mark">
              {s.text}
            </mark>
          ) : (
            <span key={`${n}-${s.id}`} className={scanning ? "pen-scan" : undefined} style={{ ["--i" as string]: i }}>
              {s.text}
            </span>
          ),
        )}
      </p>

      <div className="mt-6 border-t border-line px-5 pb-5 pt-5 sm:px-8 sm:pb-7">
        <p className="text-lg font-semibold leading-snug text-ink">{q.claim}</p>
        <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Your answer">
          {OPTIONS.map((o) => {
            const state = !given ? "open" : o === q.answer ? "right" : o === given ? "wrong" : "off";
            return (
              <button
                key={o}
                type="button"
                aria-pressed={given === o}
                aria-disabled={given !== null}
                onClick={() => !given && setGiven(o)}
                className={`h-12 rounded-lg border-2 px-1 text-sm font-semibold sm:text-[15px] ${
                  state === "open"
                    ? "border-ink text-ink hover:bg-highlight hover:text-highlight-ink"
                    : state === "right"
                      ? "border-success bg-success/10 text-success"
                      : state === "wrong"
                        ? "border-danger text-danger line-through decoration-2"
                        : "border-line text-muted"
                }`}
              >
                {o}
              </button>
            );
          })}
        </div>
        <div className="mt-4 min-h-[7.25rem] sm:min-h-[6.25rem]" aria-live="polite">
          {given ? (
            <div key={n} className="rise">
              <p className="text-ink">
                <strong className={`font-semibold ${right ? "text-success" : "text-danger"}`}>{right ? "Correct." : `It is ${q.answer}.`}</strong> {q.why[given]}
              </p>
              <button
                type="button"
                onClick={() => {
                  setN((n + 1) % QUESTIONS.length);
                  setGiven(null);
                }}
                className="mt-2 inline-flex h-10 items-center font-semibold text-ink underline decoration-highlight decoration-[5px] underline-offset-4 hover:decoration-[9px]"
              >
                {n === QUESTIONS.length - 1 ? "Start again" : "Next question"}
              </button>
            </div>
          ) : (
            <p className="text-muted">Answer it, and the pen shows you the proof.</p>
          )}
        </div>
      </div>
    </section>
  );
}
