import { z } from "zod";
import type { Evidence, QuestionGroup } from "../content/schema";

/**
 * The simple form an uploader fills in for the book's own questions (path 1). Each question has a kind;
 * neighbouring questions of the same kind (and word limit) become one question group. The vision model reads
 * questions from a photo into this same shape, and the uploader checks it before publishing.
 * Evidence is optional: without it, feedback shows the right answer without a highlight.
 */
export const DRAFT_KINDS = ["tfng", "ynng", "mc", "text", "paragraph"] as const;
export type DraftKind = (typeof DRAFT_KINDS)[number];

export const DRAFT_KIND_LABELS: Record<DraftKind, string> = {
  tfng: "True / False / Not Given",
  ynng: "Yes / No / Not Given",
  mc: "Multiple choice (one answer)",
  text: "Short answer / gap (words from the text)",
  paragraph: "Which paragraph?",
};

const INSTRUCTIONS: Record<DraftKind, string> = {
  tfng: "Do the following statements agree with the information given in the passage? Write TRUE, FALSE or NOT GIVEN.",
  ynng: "Do the following statements agree with the views of the writer? Write YES, NO or NOT GIVEN.",
  mc: "Choose the correct letter.",
  text: "Answer the questions using words from the passage.",
  paragraph: "Which paragraph contains the following information? You may use any letter more than once.",
};

export const DraftQuestionSchema = z.object({
  kind: z.enum(DRAFT_KINDS),
  /** Statement, question or sentence with a gap. */
  prompt: z.string().max(1000),
  /** Multiple choice only: option texts in order (keys A, B, C...). */
  options: z.array(z.string().max(500)).max(8).default([]),
  /** TRUE/FALSE/NOT GIVEN, YES/NO/NOT GIVEN, an option letter, a paragraph letter, or accepted words separated by "/". */
  answer: z.string().max(300),
  /** Text answers only: NO MORE THAN n WORDS (1–5). */
  maxWords: z.number().int().min(1).max(5).default(3),
  /** Optional evidence: paragraph letter + a sentence from it. */
  evidenceParagraph: z.string().max(1).default(""),
  evidenceQuote: z.string().max(1000).default(""),
});
export type DraftQuestion = z.infer<typeof DraftQuestionSchema>;

export const DraftQuestionsSchema = z.array(DraftQuestionSchema).max(60);

const judgement = (answer: string, yes: string, no: string) => {
  const a = answer.trim().toUpperCase().replace(/[\s_]+/g, " ");
  if (a === yes || a === yes[0]) return yes;
  if (a === no || a === no[0]) return no;
  if (a === "NOT GIVEN" || a === "NG") return "NOT_GIVEN";
  return null;
};

/** Problems that stop a draft question becoming a question (missing prompt, answer or options). */
export function draftQuestionProblems(q: DraftQuestion, n: number, paragraphCount: number): string[] {
  const out: string[] = [];
  const letters = Array.from({ length: paragraphCount }, (_, i) => String.fromCharCode(65 + i));
  if (!q.prompt.trim()) out.push(`Question ${n}: write the question.`);
  const answer = q.answer.trim();
  if (!answer) out.push(`Question ${n}: add the answer.`);
  else if (q.kind === "tfng" && !judgement(answer, "TRUE", "FALSE")) out.push(`Question ${n}: the answer must be TRUE, FALSE or NOT GIVEN.`);
  else if (q.kind === "ynng" && !judgement(answer, "YES", "NO")) out.push(`Question ${n}: the answer must be YES, NO or NOT GIVEN.`);
  else if (q.kind === "mc") {
    const options = q.options.filter((o) => o.trim());
    if (options.length < 3) out.push(`Question ${n}: give at least 3 options.`);
    const keys = options.map((_, i) => String.fromCharCode(65 + i));
    if (!keys.includes(answer.toUpperCase())) out.push(`Question ${n}: the answer must be one of the option letters.`);
  } else if (q.kind === "paragraph" && !letters.includes(answer.toUpperCase()))
    out.push(`Question ${n}: the answer must be a paragraph letter (${letters[0]}–${letters[letters.length - 1]}).`);
  if (q.evidenceQuote.trim() && !letters.includes(q.evidenceParagraph.toUpperCase()))
    out.push(`Question ${n}: pick the paragraph of the evidence sentence.`);
  return out;
}

function evidence(q: DraftQuestion): Evidence[] {
  const quote = q.evidenceQuote.trim();
  // Stored as typed (not checked against the text): the uploader is responsible for it.
  return quote.length >= 3 && q.evidenceParagraph ? [{ paragraph: q.evidenceParagraph.toUpperCase(), quote }] : [];
}

/** Draft questions → question groups in the content contract, numbered 1..N in the order given. */
export function draftToGroups(draft: DraftQuestion[]): QuestionGroup[] {
  const groups: QuestionGroup[] = [];
  let current: { kind: DraftKind; maxWords: number; group: QuestionGroup } | null = null;
  draft.forEach((q, i) => {
    const number = i + 1;
    const sameGroup = current && current.kind === q.kind && (q.kind !== "text" || current.maxWords === q.maxWords);
    if (!sameGroup) {
      const base = { instructions: INSTRUCTIONS[q.kind], items: [] as never[] };
      const group: QuestionGroup =
        q.kind === "tfng"
          ? { ...base, type: "true_false_not_given" }
          : q.kind === "ynng"
            ? { ...base, type: "yes_no_not_given" }
            : q.kind === "mc"
              ? { ...base, type: "multiple_choice", selectCount: 1 }
              : q.kind === "paragraph"
                ? { ...base, type: "matching_information", allowReuse: true }
                : { ...base, type: "short_answer", wordLimit: { maxWords: q.maxWords, allowNumber: true } };
      if (group.type === "short_answer") group.instructions = `Answer the questions. Write NO MORE THAN ${["ONE WORD", "TWO WORDS", "THREE WORDS", "FOUR WORDS", "FIVE WORDS"][q.maxWords - 1]} AND/OR A NUMBER from the passage for each answer.`;
      groups.push(group);
      current = { kind: q.kind, maxWords: q.maxWords, group };
    }
    const g = current!.group;
    const common = { number, skill: "detail" as const, evidence: evidence(q) };
    const prompt = q.prompt.trim();
    const answer = q.answer.trim();
    switch (g.type) {
      case "true_false_not_given":
        g.items.push({ ...common, statement: prompt, answer: judgement(answer, "TRUE", "FALSE") as "TRUE" });
        break;
      case "yes_no_not_given":
        g.items.push({ ...common, statement: prompt, answer: judgement(answer, "YES", "NO") as "YES" });
        break;
      case "multiple_choice":
        g.items.push({
          ...common,
          question: prompt,
          options: q.options.filter((o) => o.trim()).map((text, k) => ({ key: String.fromCharCode(65 + k), text: text.trim() })),
          answer: [answer.toUpperCase()],
        });
        break;
      case "matching_information":
        g.items.push({ ...common, statement: prompt, answer: answer.toUpperCase() });
        break;
      case "short_answer":
        g.items.push({
          ...common,
          question: prompt,
          acceptedAnswers: answer
            .split("/")
            .map((a) => a.trim())
            .filter(Boolean),
        });
        break;
    }
  });
  return groups;
}

/** Question groups produced by draftToGroups → the editable draft again (for editing a saved draft). */
export function groupsToDraft(groups: unknown): DraftQuestion[] {
  if (!Array.isArray(groups)) return [];
  const out: DraftQuestion[] = [];
  for (const g of groups as QuestionGroup[]) {
    for (const item of g.items ?? []) {
      const ev = item.evidence?.[0];
      const base = { options: [] as string[], maxWords: 3, evidenceParagraph: ev?.paragraph ?? "", evidenceQuote: ev?.quote ?? "" };
      if (g.type === "true_false_not_given" && "statement" in item)
        out.push({ ...base, kind: "tfng", prompt: item.statement, answer: String(item.answer).replace("_", " ") });
      else if (g.type === "yes_no_not_given" && "statement" in item)
        out.push({ ...base, kind: "ynng", prompt: item.statement, answer: String(item.answer).replace("_", " ") });
      else if (g.type === "multiple_choice" && "options" in item)
        out.push({ ...base, kind: "mc", prompt: item.question, options: item.options.map((o) => o.text), answer: item.answer[0] ?? "" });
      else if (g.type === "matching_information" && "statement" in item)
        out.push({ ...base, kind: "paragraph", prompt: item.statement, answer: String(item.answer) });
      else if (g.type === "short_answer" && "question" in item && "acceptedAnswers" in item)
        out.push({ ...base, kind: "text", prompt: item.question, answer: item.acceptedAnswers.join(" / "), maxWords: g.wordLimit.maxWords });
    }
  }
  return out;
}

export const emptyDraftQuestion = (kind: DraftKind = "tfng"): DraftQuestion => ({
  kind,
  prompt: "",
  options: kind === "mc" ? ["", "", "", ""] : [],
  answer: "",
  maxWords: 3,
  evidenceParagraph: "",
  evidenceQuote: "",
});
