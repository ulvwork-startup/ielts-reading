import type { ReactNode } from "react";
import { itemMarks, QUESTION_TYPE_LABELS, type QuestionGroup } from "@/lib/content/schema";
import { describeWordLimit } from "@/lib/content/text";

/**
 * Read-only view of a question group (Phase 1). Answers are never rendered here.
 * Phase 2 replaces the static blanks with inputs.
 */
export function QuestionGroupView({ group }: { group: QuestionGroup }) {
  const first = group.items[0].number;
  const lastItem = group.items[group.items.length - 1];
  const last = lastItem.number + itemMarks(lastItem) - 1;

  return (
    <section className="rounded-xl border border-line bg-surface p-5" aria-labelledby={`q-${first}`}>
      <header className="mb-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id={`q-${first}`} className="font-semibold text-ink">
            {first === last ? `Question ${first}` : `Questions ${first}–${last}`}
          </h3>
          <span className="text-xs text-muted">{QUESTION_TYPE_LABELS[group.type]}</span>
        </div>
        <p className="mt-1 text-sm text-muted">{group.instructions}</p>
        {"wordLimit" in group && group.wordLimit && (
          <p className="mt-2 inline-block rounded bg-accent-soft px-2 py-0.5 text-[11px] font-semibold tracking-wide text-accent-strong">
            {describeWordLimit(group.wordLimit)}
          </p>
        )}
      </header>
      <GroupBody group={group} />
    </section>
  );
}

function GroupBody({ group }: { group: QuestionGroup }) {
  switch (group.type) {
    case "true_false_not_given":
    case "yes_no_not_given": {
      const choices = group.type === "true_false_not_given" ? ["TRUE", "FALSE", "NOT GIVEN"] : ["YES", "NO", "NOT GIVEN"];
      return (
        <ol className="space-y-3">
          {group.items.map((item) => (
            <Numbered key={item.number} n={item.number}>
              <p>{item.statement}</p>
              <ChoicePills choices={choices} />
            </Numbered>
          ))}
        </ol>
      );
    }

    case "multiple_choice":
      return (
        <ol className="space-y-4">
          {group.items.map((item) => (
            <Numbered key={item.number} n={item.number} span={itemMarks(item)}>
              <p className="font-medium">{item.question}</p>
              <ul className="mt-2 space-y-1.5">
                {item.options.map((o) => (
                  <li key={o.key} className="flex gap-2">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded border border-line text-xs font-semibold text-muted">
                      {o.key}
                    </span>
                    <span>{o.text}</span>
                  </li>
                ))}
              </ul>
            </Numbered>
          ))}
        </ol>
      );

    case "matching_information":
      return (
        <ol className="space-y-2">
          {group.items.map((item) => (
            <Numbered key={item.number} n={item.number}>
              <p>
                {item.statement} <span className="gap">Paragraph</span>
              </p>
            </Numbered>
          ))}
        </ol>
      );

    case "matching_headings":
      return (
        <>
          <OptionBox title="List of headings" options={group.headings} />
          <ol className="mt-4 space-y-2">
            {group.items.map((item) => (
              <Numbered key={item.number} n={item.number}>
                <p>
                  Paragraph {item.paragraph} <span className="gap">heading</span>
                </p>
              </Numbered>
            ))}
          </ol>
        </>
      );

    case "matching_features":
      return (
        <>
          <OptionBox title="List of options" options={group.features} />
          <ol className="mt-4 space-y-2">
            {group.items.map((item) => (
              <Numbered key={item.number} n={item.number}>
                <p>
                  {item.statement} <span className="gap">letter</span>
                </p>
              </Numbered>
            ))}
          </ol>
        </>
      );

    case "matching_sentence_endings":
      return (
        <>
          <ol className="space-y-2">
            {group.items.map((item) => (
              <Numbered key={item.number} n={item.number}>
                <p>
                  {item.beginning} <span className="gap">ending</span>
                </p>
              </Numbered>
            ))}
          </ol>
          <OptionBox title="Endings" options={group.endings} className="mt-4" />
        </>
      );

    case "sentence_completion":
      return (
        <ol className="space-y-3">
          {group.items.map((item) => (
            <li key={item.number} className="leading-8">
              <Gapped text={item.sentence} />
            </li>
          ))}
        </ol>
      );

    case "summary_completion":
      return (
        <>
          <div className="rounded-lg bg-surface-2 p-4">
            {group.title && <h4 className="mb-2 text-center font-semibold">{group.title}</h4>}
            <p className="leading-8">
              <Gapped text={group.text} />
            </p>
          </div>
          {group.wordBank && <OptionBox title="Word list" options={group.wordBank} className="mt-4" columns />}
        </>
      );

    case "note_completion":
      return (
        <div className="rounded-lg bg-surface-2 p-4">
          {group.title && <h4 className="mb-2 font-semibold">{group.title}</h4>}
          <ul className="list-disc space-y-1 pl-5 leading-8">
            {group.text.split("\n").map((line, i) => (
              <li key={i}>
                <Gapped text={line} />
              </li>
            ))}
          </ul>
        </div>
      );

    case "table_completion":
      return (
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
                    <td key={c} className="border border-line px-3 py-2 leading-8">
                      <Gapped text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case "flow_chart_completion":
      return (
        <div>
          {group.title && <h4 className="mb-3 text-center font-semibold">{group.title}</h4>}
          <ol className="flex flex-col items-center">
            {group.steps.map((step, i) => (
              <li key={i} className="flex w-full flex-col items-center">
                {i > 0 && (
                  <span aria-hidden className="my-1 text-muted">
                    ↓
                  </span>
                )}
                <div className="w-full rounded-lg border border-line bg-surface-2 px-4 py-2 text-center leading-8">
                  <Gapped text={step} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      );

    case "diagram_label_completion":
      return (
        <figure className="rounded-lg border border-line bg-surface-2 p-4">
          <figcaption className="font-semibold">{group.title}</figcaption>
          <p className="mt-1 text-sm italic text-muted">{group.description}</p>
          <ul className="mt-3 space-y-2">
            {group.labels.map((label, i) => (
              <li key={i} className="flex gap-2 leading-8">
                <span aria-hidden className="text-accent">
                  ◂
                </span>
                <span>
                  <Gapped text={label} />
                </span>
              </li>
            ))}
          </ul>
        </figure>
      );

    case "short_answer":
      return (
        <ol className="space-y-3">
          {group.items.map((item) => (
            <Numbered key={item.number} n={item.number}>
              <p>{item.question}</p>
              <span className="gap mt-1">answer</span>
            </Numbered>
          ))}
        </ol>
      );
  }
}

/** Renders {{n}} placeholders as numbered blanks. */
function Gapped({ text }: { text: string }) {
  const parts = text.split(/(\{\{\d+\}\})/g);
  return (
    <>
      {parts.map((part, i) => {
        const m = part.match(/^\{\{(\d+)\}\}$/);
        return m ? (
          <span key={i} className="gap" aria-label={`Question ${m[1]}`}>
            {m[1]}
          </span>
        ) : (
          <span key={i}>{part}</span>
        );
      })}
    </>
  );
}

function Numbered({ n, span = 1, children }: { n: number; span?: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-accent-soft px-1.5 text-xs font-semibold text-accent-strong">
        {span > 1 ? `${n}–${n + span - 1}` : n}
      </span>
      <div className="flex-1">{children}</div>
    </li>
  );
}

function ChoicePills({ choices }: { choices: string[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {choices.map((c) => (
        <span key={c} className="rounded-md border border-line px-2 py-0.5 text-xs font-medium text-muted">
          {c}
        </span>
      ))}
    </div>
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
