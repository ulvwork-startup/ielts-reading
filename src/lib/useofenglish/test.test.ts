import { describe, expect, it } from "vitest";
import raw from "../../content/useofenglish/vocabulary.json";
import phrases from "../../content/useofenglish/phrases.json";
import cefrJ from "../../content/wordlists/cefr-j.json";
import octanove from "../../content/wordlists/octanove-c1c2.json";
import { vocabBank } from "./bank";
import { phraseBank, vocabularyBank } from "./schema";
import { buildTest, gradeTest, normalizeAnswer, TEST_SIZE, toPublicTest } from "./test";

describe("vocabulary bank", () => {
  it("passes the contract", () => {
    expect(vocabularyBank.safeParse(raw).success).toBe(true);
  });

  it("rejects a sentence without a gap and a box answer outside the box", () => {
    const bank = structuredClone(raw) as typeof raw;
    bank.wordFormation[0].sentence = "No gap here at all.";
    bank.wordBox[0].items[0].answer = "banana";
    const r = vocabularyBank.safeParse(bank);
    expect(r.success).toBe(false);
    const messages = r.error!.issues.map((i) => i.message).join(" | ");
    expect(messages).toContain("exactly one ___");
    expect(messages).toContain("answer not in the box");
  });
});

/** B2+ answers that neither CEFR list contains: level set by hand. Add a word here only after checking it. */
const UNLISTED = new Set(
  "allocate biodiversity comparable criterion curb deplete discrepancy emissions envious inaccessible inconsistent inefficient irrelevant irreplaceable judgemental justified overwhelmed productivity sceptical unattended underestimated vulnerability withstand".split(" "),
);

describe("vocabulary levels", () => {
  const bank = vocabBank();

  it("has no word answer below B2 on the CEFR lists among the items a test can draw", () => {
    const answers = [
      ...bank.wordFormation.filter((i) => i.level !== "B1").map((i) => i.answers[0]),
      ...bank.wordBox.filter((b) => b.level !== "B1").flatMap((b) => b.items.map((i) => i.answer)),
    ];
    const easy = answers.filter((w) => {
      const levels = [(cefrJ as Record<string, string>)[w], (octanove as Record<string, string>)[w]].filter(Boolean);
      return levels.length === 0 ? !UNLISTED.has(w) : levels.some((l) => ["A1", "A2", "B1"].includes(l));
    });
    expect(easy).toEqual([]);
  });

  it("has a valid phrase list without repeats, and every linked question is on it at the same level", () => {
    const parsed = phraseBank.parse(phrases);
    const levels = new Map([...parsed.phrasalVerbs, ...parsed.collocations].map((p) => [p.phrase, p.level as string]));
    expect(levels.size).toBe(parsed.phrasalVerbs.length + parsed.collocations.length);
    const wrong = bank.multipleChoice.filter((i) => i.phrase && levels.get(i.phrase) !== i.level).map((i) => `${i.id} ${i.phrase}`);
    expect(wrong).toEqual([]);
  });
});

describe("vocabulary test", () => {
  const bank = vocabBank();

  it("has 15 questions in four parts and is the same for the same seed", () => {
    const a = toPublicTest(buildTest(bank, 42));
    expect(a.parts.map((p) => p.questions.length)).toEqual([4, 5, 3, 3]);
    expect(a.parts.flatMap((p) => p.questions).map((q) => q.n)).toEqual(Array.from({ length: TEST_SIZE }, (_, i) => i + 1));
    expect(toPublicTest(buildTest(bank, 42))).toEqual(a);
    expect(toPublicTest(buildTest(bank, 43))).not.toEqual(a);
  });

  it("draws only B2 and C1 items", () => {
    const levels = new Map([...bank.wordFormation, ...bank.multipleChoice, ...bank.wordBox.flatMap((b) => b.items.map((i) => ({ ...i, level: b.level })))].map((i) => [i.id, i.level]));
    for (const seed of [1, 5, 9, 77, 4242]) {
      for (const q of toPublicTest(buildTest(bank, seed)).parts.flatMap((p) => p.questions)) expect(["B2", "C1"]).toContain(levels.get(q.id));
    }
  });

  it("never sends answers or explanations to the browser", () => {
    for (const seed of [1, 2, 3, 99, 12345]) {
      const t = buildTest(bank, seed);
      const json = JSON.stringify(toPublicTest(t));
      // As keys: the words themselves can appear in a sentence.
      expect(json).not.toMatch(/"(explanation|answers?|phrase|focus)":/);
      for (const it of t.wordFormation) expect(json).not.toContain(`"${it.answers[0]}"`);
    }
  });

  it("grades a perfect paper as 15 / 15 and an empty one as 0", () => {
    const t = buildTest(bank, 7);
    const answers: Record<string, string> = {};
    for (const it of t.wordFormation) answers[it.id] = it.answers[0].toUpperCase() + "  ";
    for (const it of t.wordBox.items) answers[it.id] = it.answer;
    for (const it of [...t.phrasalVerbs, ...t.collocations]) answers[it.id] = String(it.answer);
    const full = gradeTest(bank, 7, answers);
    expect(full.score).toBe(15);
    expect(full.parts.map((p) => p.score)).toEqual([4, 5, 3, 3]);

    const empty = gradeTest(bank, 7, {});
    expect(empty.score).toBe(0);
    expect(empty.questions.every((q) => q.answer.length > 0 && q.explanation.length > 0)).toBe(true);
  });

  it("marks spelling mistakes and out-of-range choices wrong", () => {
    const t = buildTest(bank, 8);
    const wf = t.wordFormation[0];
    const mc = t.phrasalVerbs[0];
    const r = gradeTest(bank, 8, { [wf.id]: wf.answers[0].slice(0, -1), [mc.id]: "7" });
    expect(r.questions.find((q) => q.id === wf.id)!.correct).toBe(false);
    expect(r.questions.find((q) => q.id === mc.id)!.correct).toBe(false);
  });

  it("normalizes case, spaces and curly apostrophes", () => {
    expect(normalizeAnswer("  Don’t   Know ")).toBe("don't know");
  });
});
