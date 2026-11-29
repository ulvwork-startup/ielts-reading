import type { QuestionGroup, QuestionItem } from "../content/schema";

/** One-line prompt for an item, used in the mistakes list and feedback ("Question says..."). */
export function itemPrompt(group: QuestionGroup, item: QuestionItem): string {
  const n = item.number;
  const blankOthers = (s: string) => s.replace(/\{\{(\d+)\}\}/g, (_m, k) => (Number(k) === n ? "_____" : "…"));
  const lineWithGap = (text: string, splitter: RegExp) =>
    blankOthers(text.split(splitter).find((part) => part.includes(`{{${n}}}`)) ?? text).trim();

  if ("statement" in item) return item.statement;
  if ("question" in item) return item.question;
  if ("beginning" in item) return `${item.beginning} …`;
  if ("sentence" in item) return blankOthers(item.sentence);
  if ("paragraph" in item) return `Heading for paragraph ${item.paragraph}`;

  switch (group.type) {
    case "summary_completion":
      return lineWithGap(group.text, /(?<=[.!?])\s+/);
    case "note_completion":
      return lineWithGap(group.text, /\n/);
    case "table_completion":
      return lineWithGap(group.rows.map((r) => r.join(" | ")).join("\n"), /\n/);
    case "flow_chart_completion":
      return lineWithGap(group.steps.join("\n"), /\n/);
    case "diagram_label_completion":
      return lineWithGap(group.labels.join("\n"), /\n/);
    default:
      return `Question ${n}`;
  }
}

/** Display form of a response, expanding option keys to their text (e.g. "F: main"). */
export function describeResponseFor(group: QuestionGroup, response: string | string[] | null | undefined): string {
  const options =
    group.type === "matching_headings"
      ? group.headings
      : group.type === "matching_features"
        ? group.features
        : group.type === "matching_sentence_endings"
          ? group.endings
          : group.type === "summary_completion"
            ? group.wordBank
            : undefined;
  if (!options || typeof response !== "string" || !response) return describeResponse(response);
  const o = options.find((x) => x.key === response);
  return o ? `${o.key}: ${o.text}` : response;
}

/** Display form of a learner's response. */
export function describeResponse(response: string | string[] | null | undefined): string {
  if (response === null || response === undefined) return "(no answer)";
  if (Array.isArray(response)) return response.length ? response.join(", ") : "(no answer)";
  return response.trim() ? response.replace("NOT_GIVEN", "NOT GIVEN") : "(no answer)";
}
