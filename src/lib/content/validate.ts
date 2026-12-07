import { itemMarks, type Passage, type QuestionGroup } from "./schema";
import { checkStandards } from "./standards";
import { fitsWordLimit, gapNumbers, normalizeAnswer } from "./text";

/**
 * Cross-field checks that Zod alone cannot express.
 * Returns a list of human-readable problems; an empty list means the passage is valid.
 * Run on every passage before storing it (seed data and AI-generated content).
 */
export function validatePassage(passage: Passage): string[] {
  const problems: string[] = [];
  const paragraphs = new Map(passage.paragraphs.map((p) => [p.label, p.text]));
  const fullText = normalizeAnswer(passage.paragraphs.map((p) => p.text).join(" "));

  // Paragraph labels must be A, B, C... in order.
  passage.paragraphs.forEach((p, i) => {
    const expected = String.fromCharCode(65 + i);
    if (p.label !== expected) problems.push(`Paragraph ${i + 1} is labelled ${p.label}, expected ${expected}`);
  });

  // Question numbers run 1..N with no gaps (multi-mark items take several numbers).
  let next = 1;
  for (const group of passage.questionGroups) {
    for (const item of group.items) {
      if (item.number !== next) problems.push(`Expected question ${next}, found ${item.number}`);
      next = item.number + itemMarks(item);
    }
  }

  for (const group of passage.questionGroups) {
    const where = (n: number) => `Q${n} (${group.type})`;

    for (const item of group.items) {
      // Evidence must quote the passage exactly.
      for (const ev of item.evidence) {
        const text = paragraphs.get(ev.paragraph);
        if (!text) problems.push(`${where(item.number)}: evidence points to missing paragraph ${ev.paragraph}`);
        else if (!text.includes(ev.quote))
          problems.push(`${where(item.number)}: evidence quote not found in paragraph ${ev.paragraph}: "${ev.quote}"`);
      }
      const notGiven = "answer" in item && item.answer === "NOT_GIVEN";
      if (notGiven && item.evidence.length > 0)
        problems.push(`${where(item.number)}: NOT_GIVEN answers must not have evidence`);
      if (!notGiven && item.evidence.length === 0) problems.push(`${where(item.number)}: missing evidence`);
    }

    problems.push(...checkGroup(group, paragraphs, fullText));
  }

  // Official IELTS format rules and paraphrase rules (docs/IELTS-SPEC.md).
  problems.push(...checkStandards(passage));

  return problems;
}

function checkGroup(group: QuestionGroup, paragraphs: Map<string, string>, fullText: string): string[] {
  const problems: string[] = [];
  const where = (n: number) => `Q${n} (${group.type})`;
  const keysOf = (opts: { key: string }[]) => {
    const keys = opts.map((o) => o.key);
    if (new Set(keys).size !== keys.length) problems.push(`${group.type}: duplicate option keys`);
    return new Set(keys);
  };

  /** Completion answers must fit the word limit and come from the passage. */
  const checkFromPassage = (n: number, accepted: string[], limit: { maxWords: number; allowNumber: boolean }) => {
    for (const a of accepted) {
      if (!fitsWordLimit(a, limit)) problems.push(`${where(n)}: "${a}" breaks the word limit`);
    }
    if (!fullText.includes(normalizeAnswer(accepted[0])))
      problems.push(`${where(n)}: first accepted answer "${accepted[0]}" does not appear in the passage`);
  };

  /** Every item has exactly one {{n}} gap in the template and there are no extra gaps. */
  const checkGaps = (template: string, numbers: number[]) => {
    const gaps = gapNumbers(template);
    for (const n of numbers) {
      const count = gaps.filter((g) => g === n).length;
      if (count !== 1) problems.push(`${where(n)}: gap {{${n}}} appears ${count} times`);
    }
    for (const g of gaps) if (!numbers.includes(g)) problems.push(`${group.type}: gap {{${g}}} has no question`);
  };

  switch (group.type) {
    case "true_false_not_given":
    case "yes_no_not_given":
      break;

    case "multiple_choice":
      for (const item of group.items) {
        const keys = keysOf(item.options);
        if (item.answer.length !== group.selectCount)
          problems.push(`${where(item.number)}: needs ${group.selectCount} answer(s), has ${item.answer.length}`);
        if (new Set(item.answer).size !== item.answer.length) problems.push(`${where(item.number)}: duplicate answers`);
        for (const a of item.answer) if (!keys.has(a)) problems.push(`${where(item.number)}: answer ${a} is not an option`);
      }
      break;

    case "matching_information":
      for (const item of group.items)
        if (!paragraphs.has(item.answer)) problems.push(`${where(item.number)}: paragraph ${item.answer} does not exist`);
      if (!group.allowReuse) problems.push(...uniqueAnswers(group.type, group.items.map((i) => i.answer)));
      break;

    case "matching_headings": {
      const keys = keysOf(group.headings);
      if (group.headings.length <= group.items.length)
        problems.push(`${group.type}: needs more headings than paragraphs (distractors)`);
      for (const item of group.items) {
        if (!paragraphs.has(item.paragraph))
          problems.push(`${where(item.number)}: paragraph ${item.paragraph} does not exist`);
        if (!keys.has(item.answer)) problems.push(`${where(item.number)}: heading ${item.answer} does not exist`);
      }
      problems.push(...uniqueAnswers(group.type, group.items.map((i) => i.answer)));
      problems.push(...uniqueAnswers(`${group.type} paragraphs`, group.items.map((i) => i.paragraph)));
      break;
    }

    case "matching_features": {
      const keys = keysOf(group.features);
      for (const item of group.items)
        if (!keys.has(item.answer)) problems.push(`${where(item.number)}: feature ${item.answer} does not exist`);
      if (!group.allowReuse) problems.push(...uniqueAnswers(group.type, group.items.map((i) => i.answer)));
      break;
    }

    case "matching_sentence_endings": {
      const keys = keysOf(group.endings);
      if (group.endings.length <= group.items.length)
        problems.push(`${group.type}: needs more endings than sentences (distractors)`);
      for (const item of group.items)
        if (!keys.has(item.answer)) problems.push(`${where(item.number)}: ending ${item.answer} does not exist`);
      problems.push(...uniqueAnswers(group.type, group.items.map((i) => i.answer)));
      break;
    }

    case "sentence_completion":
      for (const item of group.items) {
        checkGaps(item.sentence, [item.number]);
        checkFromPassage(item.number, item.acceptedAnswers, group.wordLimit);
      }
      break;

    case "summary_completion": {
      checkGaps(group.text, group.items.map((i) => i.number));
      if (!!group.wordBank === !!group.wordLimit)
        problems.push(`${group.type}: needs exactly one of wordBank or wordLimit`);
      if (group.wordBank) {
        const keys = keysOf(group.wordBank);
        for (const item of group.items) {
          if (item.acceptedAnswers.length !== 1 || !keys.has(item.acceptedAnswers[0]))
            problems.push(`${where(item.number)}: answer must be one word-bank key`);
        }
        problems.push(...uniqueAnswers(group.type, group.items.map((i) => i.acceptedAnswers[0])));
      } else if (group.wordLimit) {
        for (const item of group.items) checkFromPassage(item.number, item.acceptedAnswers, group.wordLimit);
      }
      break;
    }

    case "note_completion":
      checkGaps(group.text, group.items.map((i) => i.number));
      for (const item of group.items) checkFromPassage(item.number, item.acceptedAnswers, group.wordLimit);
      break;

    case "table_completion":
      for (const row of group.rows)
        if (row.length !== group.columns.length) problems.push(`${group.type}: row length does not match columns`);
      checkGaps(group.rows.flat().join("\n"), group.items.map((i) => i.number));
      for (const item of group.items) checkFromPassage(item.number, item.acceptedAnswers, group.wordLimit);
      break;

    case "flow_chart_completion":
      checkGaps(group.steps.join("\n"), group.items.map((i) => i.number));
      for (const item of group.items) checkFromPassage(item.number, item.acceptedAnswers, group.wordLimit);
      break;

    case "diagram_label_completion":
      checkGaps(group.labels.join("\n"), group.items.map((i) => i.number));
      for (const item of group.items) checkFromPassage(item.number, item.acceptedAnswers, group.wordLimit);
      break;

    case "short_answer":
      for (const item of group.items) checkFromPassage(item.number, item.acceptedAnswers, group.wordLimit);
      break;

    default: {
      const exhaustive: never = group;
      problems.push(`Unknown question type ${(exhaustive as { type: string }).type}`);
    }
  }

  return problems;
}

function uniqueAnswers(label: string, answers: string[]): string[] {
  return new Set(answers).size === answers.length ? [] : [`${label}: the same answer is used twice`];
}
