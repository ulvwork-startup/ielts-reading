import { mulberry32 } from "../lessons/progress";
import { GAP, type MultipleChoiceItem, type VocabularyBank, type WordBoxSet, type WordFormationItem } from "./schema";

/**
 * A vocabulary section test (feature 37): 15 questions in three parts, as in the exam.
 * A test is rebuilt from its seed on every request, so nothing is stored before submit and
 * the answers never reach the browser (same rule as the reading questions).
 */
export const TEST_SHAPE = { wordFormation: 5, multipleChoice: 5 } as const;
export const TEST_SIZE = TEST_SHAPE.wordFormation + 5 + TEST_SHAPE.multipleChoice;

export type PartKind = "word-formation" | "word-box" | "multiple-choice";
export const PART_TITLES: Record<PartKind, string> = {
  "word-formation": "Word formation",
  "word-box": "Gap fill from a box",
  "multiple-choice": "Multiple choice",
};

type Built = { seed: number; wordFormation: WordFormationItem[]; wordBox: WordBoxSet; boxOrder: string[]; multipleChoice: MultipleChoiceItem[] };

export type PublicQuestion = { n: number; id: string; before: string; after: string; root?: string; options?: string[] };
export type PublicPart = { kind: PartKind; title: string; instructions: string; words?: string[]; questions: PublicQuestion[] };
export type PublicTest = { seed: number; size: number; parts: PublicPart[] };

function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A fresh seed for a new test (kept out of components: render must stay pure). */
export function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

export function buildTest(bank: VocabularyBank, seed: number): Built {
  if (bank.wordFormation.length < TEST_SHAPE.wordFormation || bank.multipleChoice.length < TEST_SHAPE.multipleChoice || bank.wordBox.length === 0)
    throw new Error("Vocabulary bank is too small for a test");
  const rand = mulberry32(seed);
  const wordFormation = shuffle(bank.wordFormation, rand).slice(0, TEST_SHAPE.wordFormation);
  const wordBox = bank.wordBox[Math.floor(rand() * bank.wordBox.length)];
  const boxOrder = shuffle(wordBox.words, rand);
  const multipleChoice = shuffle(bank.multipleChoice, rand).slice(0, TEST_SHAPE.multipleChoice);
  return { seed, wordFormation, wordBox, boxOrder, multipleChoice };
}

function split(sentence: string): { before: string; after: string } {
  const [before, after] = sentence.split(GAP);
  return { before, after };
}

export function toPublicTest(t: Built): PublicTest {
  let n = 0;
  return {
    seed: t.seed,
    size: TEST_SIZE,
    parts: [
      {
        kind: "word-formation",
        title: PART_TITLES["word-formation"],
        instructions: "Use the word in capitals to form a word that fits the gap.",
        questions: t.wordFormation.map((it) => ({ n: ++n, id: it.id, ...split(it.sentence), root: it.root })),
      },
      {
        kind: "word-box",
        title: PART_TITLES["word-box"],
        instructions: "Complete each sentence with a word from the box. Use each word once. There are two extra words.",
        words: t.boxOrder,
        questions: t.wordBox.items.map((it) => ({ n: ++n, id: it.id, ...split(it.sentence) })),
      },
      {
        kind: "multiple-choice",
        title: PART_TITLES["multiple-choice"],
        instructions: "Choose the word or phrase that best fits the gap.",
        questions: t.multipleChoice.map((it) => ({ n: ++n, id: it.id, ...split(it.sentence), options: it.options })),
      },
    ],
  };
}

/** Case, spacing and curly apostrophes never cost a mark; spelling does (as in the exam). */
export function normalizeAnswer(s: string): string {
  return s.trim().toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ");
}

export type QuestionResult = {
  n: number;
  id: string;
  kind: PartKind;
  given: string;
  correct: boolean;
  /** The right answer as shown to the learner (option text for multiple choice). */
  answer: string;
  explanation: string;
};
export type TestResult = { seed: number; score: number; size: number; parts: { kind: PartKind; title: string; score: number; size: number }[]; questions: QuestionResult[] };

/** Grades a submitted test. `answers` maps question id to the typed word, box word or option index. */
export function gradeTest(bank: VocabularyBank, seed: number, answers: Record<string, string>): TestResult {
  const t = buildTest(bank, seed);
  const questions: QuestionResult[] = [];
  let n = 0;
  for (const it of t.wordFormation) {
    const given = answers[it.id] ?? "";
    questions.push({ n: ++n, id: it.id, kind: "word-formation", given, correct: it.answers.includes(normalizeAnswer(given)), answer: it.answers[0], explanation: it.explanation });
  }
  for (const it of t.wordBox.items) {
    const given = answers[it.id] ?? "";
    questions.push({ n: ++n, id: it.id, kind: "word-box", given, correct: normalizeAnswer(given) === it.answer, answer: it.answer, explanation: it.explanation });
  }
  for (const it of t.multipleChoice) {
    const raw = answers[it.id] ?? "";
    const idx = /^[0-3]$/.test(raw) ? Number(raw) : -1;
    questions.push({
      n: ++n,
      id: it.id,
      kind: "multiple-choice",
      given: idx >= 0 ? it.options[idx] : "",
      correct: idx === it.answer,
      answer: it.options[it.answer],
      explanation: it.explanation,
    });
  }
  const parts = (Object.keys(PART_TITLES) as PartKind[]).map((kind) => {
    const qs = questions.filter((q) => q.kind === kind);
    return { kind, title: PART_TITLES[kind], score: qs.filter((q) => q.correct).length, size: qs.length };
  });
  return { seed, score: questions.filter((q) => q.correct).length, size: questions.length, parts, questions };
}
