import type { Passage, QuestionGroup, QuestionItem, QuestionType } from "./schema";

/**
 * Official IELTS Academic Reading format rules and our item-quality rules (docs/IELTS-SPEC.md).
 * Pure functions. `validatePassage` runs every rule here, so the bank, the seed data and every
 * generated passage meet them. Uploaded passages (feature 30) are exempt on purpose.
 */

/** Types whose items follow the order of the information in the text (ielts.org; T/F/NG and Y/N/NG by convention). */
export const ORDERED_TYPES: ReadonlySet<QuestionType> = new Set([
  "multiple_choice",
  "true_false_not_given",
  "yes_no_not_given",
  "matching_sentence_endings",
  "sentence_completion",
  "short_answer",
]);

/** Types whose answers usually come from one part of the text rather than the whole text. */
export const ONE_PART_TYPES: ReadonlySet<QuestionType> = new Set([
  "summary_completion",
  "note_completion",
  "table_completion",
  "flow_chart_completion",
  "diagram_label_completion",
]);

/** A summary-type group may draw on at most this many consecutive paragraphs. */
export const ONE_PART_MAX_PARAGRAPHS = 3;

/**
 * Longest run of consecutive words a question stem may share with its evidence (a copied stem gives the answer
 * away). Real IELTS stems paraphrase; our scaffolded low levels (band 4–5.5, below the real test's range) allow
 * more copying and tighten step by step.
 */
export function maxCopiedRun(band: number): number {
  if (band < 5) return 7;
  if (band < 6) return 5;
  return 4;
}

/** From this band, judgement and MC statements must paraphrase: at most this share of content words repeated from the evidence. */
export const PARAPHRASE_FROM_BAND = 6;
export const MAX_OVERLAP = 0.7;

const STOP = new Set(
  (
    "a an the of to in on at for by with from and or but is are was were be been being has have had do does did it its " +
    "this that these those as than then there their they them he she his her we our you your i not no can could may might " +
    "will would should must which who whom whose what when where why how all some any more most many much such also only " +
    "into over under about after before between during through so if very other one two three"
  ).split(" "),
);

export const tokens = (s: string): string[] =>
  s
    .replace(/\{\{\d+\}\}/g, " ")
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .match(/[a-z]+(?:'[a-z]+)?|\d[\d,.]*/g) ?? [];

/** Rough stemming, enough to match "bridges"/"bridge" and "cracking"/"crack". */
const stem = (w: string) =>
  w
    .replace(/ies$/, "y")
    .replace(/([^s])s$/, "$1")
    .replace(/(ing|ed|ly)$/, "");
const contentWords = (s: string) => tokens(s).filter((w) => w.length > 2 && !STOP.has(w)).map(stem);

/** Longest run of identical consecutive words shared by two texts. */
export function longestSharedRun(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  let best = 0;
  // Dynamic programming over suffix matches: O(|A|·|B|), texts are short.
  let prev = new Array<number>(B.length + 1).fill(0);
  for (let i = 1; i <= A.length; i++) {
    const cur = new Array<number>(B.length + 1).fill(0);
    for (let j = 1; j <= B.length; j++) {
      if (A[i - 1] === B[j - 1]) {
        cur[j] = prev[j - 1] + 1;
        if (cur[j] > best) best = cur[j];
      }
    }
    prev = cur;
  }
  return best;
}

/** Share of the stem's content words that also appear in the evidence (0 = fully paraphrased, 1 = copied). */
export function contentOverlap(stemText: string, evidence: string): number {
  const words = contentWords(stemText);
  if (words.length === 0) return 0;
  const inEvidence = new Set(contentWords(evidence));
  return words.filter((w) => inEvidence.has(w)).length / words.length;
}

/** The learner-facing wording of an item, if it has its own (headings and gap-in-shared-text items do not). */
export function itemStem(group: QuestionGroup, item: QuestionItem): string | null {
  if ("statement" in item) return item.statement;
  if ("question" in item) return item.question;
  if ("sentence" in item) return item.sentence;
  if ("beginning" in item) return item.beginning;
  if (group.type === "summary_completion" || group.type === "note_completion") {
    // The line of the shared text that holds this gap.
    const n = `{{${item.number}}}`;
    return group.text.split(/(?<=[.!?\n])\s*/).find((s) => s.includes(n)) ?? null;
  }
  if (group.type === "flow_chart_completion") return group.steps.find((s) => s.includes(`{{${item.number}}}`)) ?? null;
  if (group.type === "table_completion")
    return group.rows.flat().find((c) => c.includes(`{{${item.number}}}`)) ?? null;
  if (group.type === "diagram_label_completion")
    return group.labels.find((l) => l.includes(`{{${item.number}}}`)) ?? null;
  return null;
}

export function checkStandards(passage: Passage): string[] {
  const problems: string[] = [];
  const index = new Map(passage.paragraphs.map((p, i) => [p.label, i]));
  const position = (ev: { paragraph: string; quote: string }) => {
    const i = index.get(ev.paragraph) ?? 0;
    return i * 1e6 + Math.max(0, passage.paragraphs[i].text.indexOf(ev.quote));
  };

  for (const group of passage.questionGroups) {
    const where = (n: number) => `Q${n} (${group.type})`;

    // Text order.
    if (ORDERED_TYPES.has(group.type)) {
      let last = -1;
      let lastNumber = 0;
      for (const item of group.items) {
        if (item.evidence.length === 0) continue; // NOT GIVEN has no place in the text
        const at = Math.min(...item.evidence.map(position));
        if (at < last) problems.push(`${where(item.number)}: answer comes before Q${lastNumber} in the text (items must follow text order)`);
        if (at > last) {
          last = at;
          lastNumber = item.number;
        }
      }
    }

    // "More than once" wording must match whether options can be reused.
    if (group.type === "matching_information" || group.type === "matching_features") {
      const says = /more than once/i.test(group.instructions);
      if (group.allowReuse && !says) problems.push(`${group.type}: options can be reused but the instructions do not say "more than once"`);
      if (!group.allowReuse && says) problems.push(`${group.type}: the instructions say "more than once" but reuse is off`);
    }

    // Paraphrase: stems must not copy their evidence.
    for (const item of group.items) {
      if (item.evidence.length === 0) continue;
      const stemText = itemStem(group, item);
      if (!stemText) continue;
      const evidence = item.evidence.map((e) => e.quote).join(" ");
      const run = longestSharedRun(stemText, evidence);
      const limit = maxCopiedRun(passage.difficulty);
      if (run > limit)
        problems.push(
          `${where(item.number)}: stem copies ${run} consecutive words from its evidence (at band ${passage.difficulty} at most ${limit}; paraphrase it)`,
        );
      if (
        passage.difficulty >= PARAPHRASE_FROM_BAND &&
        (group.type === "true_false_not_given" || group.type === "yes_no_not_given" || group.type === "multiple_choice") &&
        contentOverlap(stemText, evidence) > MAX_OVERLAP
      )
        problems.push(
          `${where(item.number)}: at band ${passage.difficulty} the statement repeats too many words of its evidence (paraphrase it)`,
        );
    }
  }

  return problems;
}

/**
 * Soft rules: the official wording is "usually", so these never reject a passage. The generator is asked to
 * follow them and `npm run content:audit` lists them.
 */
export function standardsWarnings(passage: Passage): string[] {
  const warnings: string[] = [];
  const index = new Map(passage.paragraphs.map((p, i) => [p.label, i]));
  for (const group of passage.questionGroups) {
    if (!ONE_PART_TYPES.has(group.type)) continue;
    const used = group.items.flatMap((i) => i.evidence.map((e) => index.get(e.paragraph) ?? 0));
    if (used.length > 0 && Math.max(...used) - Math.min(...used) + 1 > ONE_PART_MAX_PARAGRAPHS)
      warnings.push(
        `${group.type}: answers spread over more than ${ONE_PART_MAX_PARAGRAPHS} paragraphs (usually they come from one part of the text)`,
      );
  }
  return warnings;
}
