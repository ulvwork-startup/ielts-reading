"use client";

import { radioKeys } from "@/lib/ui/radio-keys";
import type { ReactNode } from "react";
import type { GradedItem } from "@/db/practice";
import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";
import { describeWordLimit } from "@/lib/content/text";
import type { PublicQuestionGroup, PublicQuestionItem } from "@/lib/practice/public";
import { CONFIDENCE_LABELS, type Confidence, type ItemResponse } from "@/lib/practice/types";
import { ItemFeedback } from "./item-feedback";
import { TutorPanel } from "@/components/tutor/tutor-panel";

export type GroupProps = {
  group: PublicQuestionGroup;
  paragraphLabels: string[];
  responses: Record<number, ItemResponse>;
  confidence: Record<number, Confidence>;
  results: Map<number, GradedItem> | null;
  activeEvidence: number | null;
  onAnswer: (number: number, value: ItemResponse) => void;
  /** Omit to hide the confidence rating (mock test, comprehension checks). */
  onConfidence?: (number: number, value: Confidence) => void;
  onToggleEvidence: (number: number) => void;
  /** Extra controls under an item (hints, per-item check, NOT GIVEN justification in lessons). */
  itemExtras?: (number: number) => ReactNode;
  /** Passage slug: shows "Ask the tutor" under each question (practice and lessons only). */
  tutorSlug?: string;
  /** With tutorSlug: show the tutor only for these items (coach: after the learner explained a wrong answer). */
  tutorFor?: (number: number) => boolean;
  /** Coach: the explanation after a wrong answer is required, and this is called once it is saved. */
  onReflected?: (number: number) => void;
};

/** Whether the learner has given any answer for item n (or any item of a multi-answer span). */
function answered(responses: Record<number, ItemResponse>, n: number, span = 1): boolean {
  for (let k = n; k < n + span; k++) {
    const v = responses[k];
    if (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && String(v).trim() !== "") return true;
  }
  return false;
}

const marksOf = (item: PublicQuestionItem, group: PublicQuestionGroup) =>
  group.type === "multiple_choice" ? group.selectCount : 1;

/** One question group with inputs for its type, and feedback once results exist (Phase 2). */
export function QuestionGroupPractice(rawProps: GroupProps) {
  const { tutorSlug } = rawProps;
  const props: GroupProps = tutorSlug
    ? {
        ...rawProps,
        itemExtras: (n) => (
          <>
            {rawProps.itemExtras?.(n)}
            {(rawProps.tutorFor?.(n) ?? true) && <TutorPanel slug={tutorSlug} number={n} />}
          </>
        ),
      }
    : rawProps;
  const { group } = props;
  const first = group.items[0].number;
  const lastItem = group.items[group.items.length - 1];
  const last = lastItem.number + marksOf(lastItem, group) - 1;

  return (
    <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-labelledby={`q-${first}`}>
      <header className="mb-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id={`q-${first}`} className="font-semibold text-ink">
            {first === last ? `Question ${first}` : `Questions ${first}–${last}`}
          </h3>
          <span className="text-xs text-muted">{QUESTION_TYPE_LABELS[group.type]}</span>
        </div>
        <p className="mt-1 text-sm text-muted">{group.instructions}</p>
        {"wordLimit" in group && group.wordLimit && (
          <p className="mt-2 inline-block rounded-md bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-strong">
            {describeWordLimit(group.wordLimit)}
          </p>
        )}
      </header>
      <GroupBody {...props} />
    </section>
  );
}

function GroupBody(props: GroupProps) {
  const { group, responses, onAnswer } = props;
  const str = (n: number) => (typeof responses[n] === "string" ? (responses[n] as string) : "");
  // An item locks once it has a result (whole group after submit, or one item in guided practice).
  const isLocked = (n: number) => props.results?.has(n) ?? false;

  switch (group.type) {
    case "true_false_not_given":
    case "yes_no_not_given": {
      const choices =
        group.type === "true_false_not_given"
          ? [
              ["TRUE", "TRUE"],
              ["FALSE", "FALSE"],
              ["NOT_GIVEN", "NOT GIVEN"],
            ]
          : [
              ["YES", "YES"],
              ["NO", "NO"],
              ["NOT_GIVEN", "NOT GIVEN"],
            ];
      return (
        <ol className="space-y-4">
          {group.items.map((item) => (
            <ItemShell key={item.number} n={item.number} {...props}>
              <p>{item.statement}</p>
              <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Question ${item.number}`} onKeyDown={radioKeys}>
                {choices.map(([value, label]) => (
                  <PillButton
                    key={value}
                    selected={str(item.number) === value}
                    disabled={isLocked(item.number)}
                    onClick={() => onAnswer(item.number, value)}
                    role="radio"
                  >
                    {label}
                  </PillButton>
                ))}
              </div>
            </ItemShell>
          ))}
        </ol>
      );
    }

    case "multiple_choice":
      return (
        <ol className="space-y-5">
          {group.items.map((item) => {
            const chosen = Array.isArray(responses[item.number]) ? (responses[item.number] as string[]) : [];
            const toggle = (key: string) => {
              if (group.selectCount === 1) return onAnswer(item.number, [key]);
              if (chosen.includes(key)) return onAnswer(item.number, chosen.filter((k) => k !== key));
              if (chosen.length < group.selectCount) onAnswer(item.number, [...chosen, key]);
            };
            return (
              <ItemShell key={item.number} n={item.number} span={group.selectCount} {...props}>
                <p className="font-medium">{item.question}</p>
                {group.selectCount > 1 && (
                  <p className="mt-0.5 text-xs text-muted">
                    Choose {group.selectCount} ({chosen.length}/{group.selectCount} selected)
                  </p>
                )}
                {/* Keys only (a file passage's answer sheet, feature 35): one row of letter buttons. */}
                <ul
                  className={item.options.every((o) => o.text === o.key) ? "mt-2 flex flex-wrap gap-1.5" : "mt-2 space-y-1.5"}
                  role={group.selectCount === 1 ? "radiogroup" : "group"}
                >
                  {item.options.map((o) => {
                    const selected = chosen.includes(o.key);
                    return (
                      <li key={o.key}>
                        <button
                          type="button"
                          role={group.selectCount === 1 ? "radio" : "checkbox"}
                          aria-checked={selected}
                          disabled={isLocked(item.number)}
                          onClick={() => toggle(o.key)}
                          className={`flex w-full gap-2 rounded-md border px-2 py-1.5 text-left transition ${
                            selected ? "border-accent bg-accent-soft" : "border-transparent hover:border-line"
                          } disabled:cursor-default`}
                        >
                          <span
                            className={`grid h-6 w-6 shrink-0 place-items-center rounded border text-xs font-semibold ${
                              selected ? "border-accent bg-accent text-surface" : "border-line text-muted"
                            }`}
                          >
                            {o.key}
                          </span>
                          {o.text !== o.key && <span>{o.text}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </ItemShell>
            );
          })}
        </ol>
      );

    case "matching_information":
      return (
        <ol className="space-y-4">
          {group.items.map((item) => (
            <ItemShell key={item.number} n={item.number} {...props}>
              <p>{item.statement}</p>
              <SelectInput
                n={item.number}
                value={str(item.number)}
                disabled={isLocked(item.number)}
                onChange={(v) => onAnswer(item.number, v)}
                placeholder="Paragraph"
                options={props.paragraphLabels.map((l) => ({ value: l, label: `Paragraph ${l}` }))}
              />
            </ItemShell>
          ))}
        </ol>
      );

    case "matching_headings":
      return (
        <>
          <OptionBox title="List of headings" options={group.headings} />
          <ol className="mt-4 space-y-4">
            {group.items.map((item) => (
              <ItemShell key={item.number} n={item.number} {...props}>
                <p>Paragraph {item.paragraph}</p>
                <SelectInput
                  n={item.number}
                  value={str(item.number)}
                  disabled={isLocked(item.number)}
                  onChange={(v) => onAnswer(item.number, v)}
                  placeholder="Choose a heading"
                  options={group.headings.map((h) => ({ value: h.key, label: `${h.key}. ${h.text}` }))}
                  wide
                />
              </ItemShell>
            ))}
          </ol>
        </>
      );

    case "matching_features":
      return (
        <>
          <OptionBox title="List of options" options={group.features} />
          <ol className="mt-4 space-y-4">
            {group.items.map((item) => (
              <ItemShell key={item.number} n={item.number} {...props}>
                <p>{item.statement}</p>
                <SelectInput
                  n={item.number}
                  value={str(item.number)}
                  disabled={isLocked(item.number)}
                  onChange={(v) => onAnswer(item.number, v)}
                  placeholder="Letter"
                  options={group.features.map((f) => ({ value: f.key, label: `${f.key}. ${f.text}` }))}
                  wide
                />
              </ItemShell>
            ))}
          </ol>
        </>
      );

    case "matching_sentence_endings":
      return (
        <>
          <OptionBox title="Endings" options={group.endings} />
          <ol className="mt-4 space-y-4">
            {group.items.map((item) => (
              <ItemShell key={item.number} n={item.number} {...props}>
                <p>{item.beginning} …</p>
                <SelectInput
                  n={item.number}
                  value={str(item.number)}
                  disabled={isLocked(item.number)}
                  onChange={(v) => onAnswer(item.number, v)}
                  placeholder="Ending"
                  options={group.endings.map((e) => ({ value: e.key, label: `${e.key}. ${e.text}` }))}
                  wide
                />
              </ItemShell>
            ))}
          </ol>
        </>
      );

    case "sentence_completion":
      return (
        <ol className="space-y-4">
          {group.items.map((item) => (
            <ItemShell key={item.number} n={item.number} {...props}>
              <p className="leading-9">
                <Gapped text={item.sentence} {...props} />
              </p>
            </ItemShell>
          ))}
        </ol>
      );

    case "short_answer":
      return (
        <ol className="space-y-4">
          {group.items.map((item) => (
            <ItemShell key={item.number} n={item.number} {...props}>
              <p>{item.question}</p>
              <GapInput n={item.number} {...props} />
            </ItemShell>
          ))}
        </ol>
      );

    case "summary_completion":
      return (
        <>
          <div className="rounded-lg bg-surface-2 p-4">
            {group.title && <h4 className="mb-2 text-center font-semibold">{group.title}</h4>}
            <p className="leading-10">
              <Gapped text={group.text} {...props} />
            </p>
          </div>
          {group.wordBank && <OptionBox title="Word list" options={group.wordBank} className="mt-4" columns />}
          <GapItemsFooter {...props} />
        </>
      );

    case "note_completion":
      return (
        <>
          <div className="rounded-lg bg-surface-2 p-4">
            {group.title && <h4 className="mb-2 font-semibold">{group.title}</h4>}
            <ul className="list-disc space-y-1 pl-5 leading-10">
              {noteLines(group.text).map((line, i) => (
                <li key={i} className={line.heading ? "-ml-5 list-none font-semibold" : undefined}>
                  <Gapped text={line.text} {...props} />
                </li>
              ))}
            </ul>
          </div>
          <GapItemsFooter {...props} />
        </>
      );

    case "table_completion":
      return (
        <>
          <div className="overflow-x-auto">
            {group.title && <h4 className="mb-2 font-semibold">{group.title}</h4>}
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  {group.columns.map((c) => (
                    <th key={c} className="border border-line bg-surface-2 px-3 py-2 text-left font-semibold">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {group.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, c) => (
                      <td key={c} className="border border-line px-3 py-2 leading-10">
                        <Gapped text={cell} {...props} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <GapItemsFooter {...props} />
        </>
      );

    case "flow_chart_completion":
      return (
        <>
          {group.title && <h4 className="mb-3 text-center font-semibold">{group.title}</h4>}
          <ol className="flex flex-col items-center">
            {group.steps.map((step, i) => (
              <li key={i} className="flex w-full flex-col items-center">
                {i > 0 && (
                  <span aria-hidden className="my-1 text-muted">
                    ↓
                  </span>
                )}
                <div className="w-full rounded-lg border border-line bg-surface-2 px-4 py-2 text-center leading-10">
                  <Gapped text={step} {...props} />
                </div>
              </li>
            ))}
          </ol>
          <GapItemsFooter {...props} />
        </>
      );

    case "diagram_label_completion":
      return (
        <>
          <figure className="rounded-lg border border-line bg-surface-2 p-4">
            <figcaption className="font-semibold">{group.title}</figcaption>
            <p className="mt-1 text-sm italic text-muted">{group.description}</p>
            <ul className="mt-3 space-y-2">
              {group.labels.map((label, i) => (
                <li key={i} className="flex gap-2 leading-10">
                  <span aria-hidden className="text-accent">
                    ◂
                  </span>
                  <span>
                    <Gapped text={label} {...props} />
                  </span>
                </li>
              ))}
            </ul>
          </figure>
          <GapItemsFooter {...props} />
        </>
      );
  }
}

/** Numbered item with its confidence rating and (after submit) feedback. */
function ItemShell({
  n,
  span = 1,
  children,
  responses,
  confidence,
  onConfidence,
  results,
  activeEvidence,
  onToggleEvidence,
  itemExtras,
  onReflected,
}: GroupProps & { n: number; span?: number; children: ReactNode }) {
  const result = results?.get(n);
  return (
    <li className="flex gap-3" data-question={n} data-answered={answered(responses, n, span) ? "" : undefined}>
      <span
        className={`mt-0.5 grid h-6 min-w-6 shrink-0 place-items-center rounded-full px-1.5 text-xs font-semibold ${
          result ? (result.correct ? "bg-success text-surface" : "bg-danger text-surface") : "bg-surface-2 text-ink"
        }`}
      >
        {span > 1 ? `${n}–${n + span - 1}` : n}
      </span>
      <div className="min-w-0 flex-1">
        {children}
        {((!result && onConfidence) || itemExtras) && (
          <div className="item-tools mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            {!result && onConfidence && <ConfidencePicker n={n} value={confidence[n]} onChange={onConfidence} compact />}
            {itemExtras?.(n)}
          </div>
        )}
        {result && (
          <ItemFeedback result={result} evidenceActive={activeEvidence === n} onToggleEvidence={() => onToggleEvidence(n)} onReflected={onReflected} />
        )}
      </div>
    </li>
  );
}

/** For gap-fill groups the inputs sit inside the text; confidence and feedback are listed underneath. */
function GapItemsFooter(props: GroupProps) {
  const { group, confidence, onConfidence, results, activeEvidence, onToggleEvidence, itemExtras, onReflected } = props;
  return (
    <ol className="mt-4 space-y-2">
      {group.items.map((item) => {
        const result = results?.get(item.number);
        return (
          <li key={item.number} className="text-sm" data-question={item.number} data-answered={answered(props.responses, item.number) ? "" : undefined}>
            {!result && (
              <div className="item-tools flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="w-6 text-xs font-semibold text-muted">{item.number}</span>
                {onConfidence && <ConfidencePicker n={item.number} value={confidence[item.number]} onChange={onConfidence} compact />}
                {itemExtras?.(item.number)}
              </div>
            )}
            {result && itemExtras && <div className="pl-8">{itemExtras(item.number)}</div>}
            {result && (
              <div className="flex gap-2">
                <span
                  className={`mt-3 grid h-6 min-w-6 shrink-0 place-items-center rounded-full text-xs font-semibold text-surface ${
                    result.correct ? "bg-success" : "bg-danger"
                  }`}
                >
                  {item.number}
                </span>
                <div className="min-w-0 flex-1">
                  <ItemFeedback
                    result={result}
                    evidenceActive={activeEvidence === item.number}
                    onToggleEvidence={() => onToggleEvidence(item.number)}
                    onReflected={onReflected}
                  />
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function ConfidencePicker({
  n,
  value,
  onChange,
  compact = false,
}: {
  n: number;
  value: Confidence | undefined;
  onChange: (n: number, v: Confidence) => void;
  compact?: boolean;
}) {
  return (
    <div className={`flex items-center gap-2 ${compact ? "" : "mt-2"}`} role="radiogroup" aria-label={`How sure are you about question ${n}?`} onKeyDown={radioKeys}>
      <span className="text-xs text-muted">How sure?</span>
      <span className="inline-flex gap-0.5">
      {([1, 2, 3] as Confidence[]).map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          onClick={() => onChange(n, c)}
          className={`h-7 rounded px-2 text-xs font-medium ${
            value === c ? "bg-highlight text-ink" : "text-muted hover:bg-surface-2 hover:text-ink"
          }`}
        >
          {CONFIDENCE_LABELS[c]}
        </button>
      ))}
      </span>
    </div>
  );
}

/** Notes as written in the bank: "- point" under plain headings, or plain lines that are all points. */
function noteLines(text: string): { text: string; heading: boolean }[] {
  const lines = text.split("\n").filter((l) => l.trim() !== "");
  const dash = /^\s*[-•–]\s+/;
  const marked = lines.some((l) => dash.test(l));
  return lines.map((l) => ({ text: l.replace(dash, ""), heading: marked && !dash.test(l) }));
}

/** Text with {{n}} gaps replaced by inputs (or word-bank selects). */
function Gapped({ text, ...props }: GroupProps & { text: string }) {
  const parts = text.split(/(\{\{\d+\}\})/g);
  return (
    <>
      {parts.map((part, i) => {
        const m = part.match(/^\{\{(\d+)\}\}$/);
        return m ? <GapInput key={i} n={Number(m[1])} {...props} inline /> : <span key={i}>{part}</span>;
      })}
    </>
  );
}

function GapInput({ n, inline = false, ...props }: GroupProps & { n: number; inline?: boolean }) {
  const { group, responses, onAnswer, results } = props;
  const value = typeof responses[n] === "string" ? (responses[n] as string) : "";
  const result = results?.get(n);
  const state = result ? (result.correct ? "border-success text-success" : "border-danger text-danger") : "border-accent";

  if (group.type === "summary_completion" && group.wordBank) {
    return (
      <span className={`mx-1 inline-flex items-center gap-1 ${inline ? "align-baseline" : ""}`}>
        <span className="text-xs font-semibold text-accent">{n}</span>
        <select
          aria-label={`Question ${n}`}
          value={value}
          disabled={!!results?.has(n)}
          onChange={(e) => onAnswer(n, e.target.value)}
          className={`rounded border-b-2 bg-surface px-1 py-0.5 text-sm ${state}`}
        >
          <option value="">—</option>
          {group.wordBank.map((w) => (
            <option key={w.key} value={w.key}>
              {w.key}. {w.text}
            </option>
          ))}
        </select>
      </span>
    );
  }

  return (
    <span className={`mx-1 inline-flex items-center gap-1 ${inline ? "align-baseline" : "mt-2"}`}>
      <span className="text-xs font-semibold text-accent">{n}</span>
      <input
        type="text"
        aria-label={`Question ${n}`}
        value={value}
        disabled={!!results?.has(n)}
        onChange={(e) => onAnswer(n, e.target.value)}
        autoComplete="off"
        spellCheck={false}
        className={`w-36 border-b-2 bg-transparent px-1 py-0.5 font-sans text-sm text-ink outline-none focus:bg-accent-soft ${state}`}
      />
    </span>
  );
}

function SelectInput({
  n,
  value,
  onChange,
  options,
  placeholder,
  disabled,
  wide = false,
}: {
  n: number;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder: string;
  disabled: boolean;
  wide?: boolean;
}) {
  return (
    <select
      aria-label={`Question ${n}`}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={`mt-2 rounded-md border border-line bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-accent ${
        wide ? "w-full max-w-md" : ""
      }`}
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function PillButton({
  selected,
  disabled,
  onClick,
  role,
  children,
}: {
  selected: boolean;
  disabled: boolean;
  onClick: () => void;
  role: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition ${
        selected ? "border-accent bg-accent text-surface" : "border-line text-muted hover:border-accent hover:text-accent"
      } disabled:cursor-default`}
    >
      {children}
    </button>
  );
}

function OptionBox({
  title,
  options,
  className = "",
  columns = false,
}: {
  title: string;
  options: { key: string; text: string }[];
  className?: string;
  columns?: boolean;
}) {
  return (
    <div className={`rounded-lg border border-line p-4 ${className}`}>
      <h4 className="mb-2 text-sm font-semibold">{title}</h4>
      <ul className={columns ? "grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4" : "space-y-1"}>
        {options.map((o) => (
          <li key={o.key} className="flex gap-2 text-sm">
            <span className="w-6 shrink-0 font-semibold text-accent">{o.key}</span>
            <span>{o.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
