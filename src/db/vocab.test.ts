import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { beesInTheCity } from "@/content/seed/bees-in-the-city";
import { createDb, type Db } from "./client";
import { runMigrations } from "./migrate";
import { checkDrill, paraphraseRound } from "./paraphrase";
import { skillScores, vocabCards, vocabReviews } from "./schema";
import { seed } from "./seed";
import { addToDeck, dueCards, dueCount, gradeCard, listDeck, lookupInPassage, revealCard } from "./vocab";

let dir: string;
let db: Db;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "ielts-vocab-test-"));
  db = createDb(`file:${path.join(dir, "test.db").replace(/\\/g, "/")}`);
  await runMigrations(db);
  await seed(db);
});

afterAll(() => {
  db.$client.close();
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch {
    /* temp folder only */
  }
});

const para = beesInTheCity.paragraphs[0];
const ref = (word: string) => ({ slug: beesInTheCity.slug, paragraph: para.label, offset: para.text.indexOf(word) + 1 });

describe("tap-a-word", () => {
  it("returns lemma, part of speech, definition and the passage sentence", async () => {
    const word = para.text.match(/\b[a-z]{6,}s\b/)![0]; // an inflected content word from the text
    const r = (await lookupInPassage(db, "u1", ref(word)))!;
    expect(r.surface).toBe(word);
    expect(r.entries.length).toBeGreaterThan(0);
    expect(r.entries[0].senses[0].definition.length).toBeGreaterThan(5);
    expect(["noun", "verb", "adjective", "adverb"]).toContain(r.entries[0].senses[0].posLabel);
    expect(para.text).toContain(r.sentence);
    expect(r.sentence).toContain(word);
    expect(r.inDeck).toBe(false);
  });

  it("returns null for an offset that is not on a word", async () => {
    expect(await lookupInPassage(db, "u1", { slug: beesInTheCity.slug, paragraph: para.label, offset: 100_000 })).toBeNull();
  });
});

describe("deck and FSRS review", () => {
  const t0 = new Date("2026-11-30T10:00:00Z");

  it("adds a word once per lemma, due immediately, with its sentence", async () => {
    const word = para.text.split(/\W+/).find((w) => w.length > 6)!;
    const first = await addToDeck(db, "u2", ref(word), t0);
    expect(first.added).toBe(true);
    expect(first.dueCount).toBe(1);
    const again = await addToDeck(db, "u2", ref(word), t0);
    expect(again.added).toBe(false);
    const [card] = await db.select().from(vocabCards).where(eq(vocabCards.userId, "u2"));
    expect(card.word).toBe(first.word);
    expect(card.context).toContain(word);
    expect(card.definition).toBeTruthy();
    expect((await lookupInPassage(db, "u2", ref(word)))!.inDeck).toBe(true);
  });

  it("asks before it answers: the prompt has the sentence, not the definition", async () => {
    const [prompt] = await dueCards(db, "u2", t0);
    expect(prompt.sentence.length).toBeGreaterThan(10);
    expect(JSON.stringify(prompt)).not.toMatch(/definition/);
    const answer = await revealCard(db, "u2", prompt.id, t0);
    expect(answer.definition).toBeTruthy();
    expect(answer.intervals[1]).toBeLessThan(answer.intervals[3]);
  });

  it("reschedules on a rating and logs the review", async () => {
    const [prompt] = await dueCards(db, "u2", t0);
    const r = await gradeCard(db, "u2", prompt.id, 3, t0);
    expect(r.due.getTime()).toBeGreaterThan(t0.getTime() + 24 * 3600 * 1000);
    expect(r.dueCount).toBe(0);
    expect(await dueCount(db, "u2", t0)).toBe(0);
    expect(await dueCount(db, "u2", r.due)).toBe(1);
    const logs = await db.select().from(vocabReviews).where(eq(vocabReviews.cardId, prompt.id));
    expect(logs).toHaveLength(1);
    expect(logs[0].rating).toBe(3);
    expect((await listDeck(db, "u2"))[0].reviews).toBe(1);
  });

  it("does not let one learner review another learner's card", async () => {
    const [card] = await db.select().from(vocabCards).where(eq(vocabCards.userId, "u2"));
    await expect(gradeCard(db, "intruder", card.id, 4, t0)).rejects.toThrow(/not found/);
    await expect(revealCard(db, "intruder", card.id, t0)).rejects.toThrow(/not found/);
  });
});

describe("paraphrase hunter", () => {
  it("builds a round without answers and checks choices on the server", async () => {
    const round = await paraphraseRound(db, "u3", { size: 4, seed: 5 });
    expect(round.length).toBeGreaterThan(0);
    expect(JSON.stringify(round)).not.toMatch(/"(correct|shared|evidence|answer|acceptedAnswers)"/);

    const d = round[0];
    // Find the right answer by asking the server (as another learner), as a learner never can in advance.
    let right = -1;
    for (let i = 0; i < d.drill.candidates.length && right === -1; i++) {
      const r = await checkDrill(db, "probe", { questionId: d.questionId, seed: d.seed, choice: i });
      if (r.correct) right = i;
    }
    expect(right).toBeGreaterThanOrEqual(0);

    const ok = await checkDrill(db, "u3", { questionId: d.questionId, seed: d.seed, choice: right });
    expect(ok.correct).toBe(true);
    const wrong = await checkDrill(db, "u3", { questionId: d.questionId, seed: d.seed, choice: (right + 1) % 4 });
    expect(wrong).toMatchObject({ correct: false, correctIndex: right });

    const [s] = await db.select().from(skillScores).where(and(eq(skillScores.userId, "u3"), eq(skillScores.skill, "skill:paraphrase")));
    expect(s.attemptsCount).toBe(2);
    expect(s.mastery).toBeGreaterThan(0);
    expect(s.mastery).toBeLessThan(1);
  });

  it("rejects out-of-range choices", async () => {
    const [d] = await paraphraseRound(db, "u3", { size: 1, seed: 8 });
    await expect(checkDrill(db, "u3", { questionId: d.questionId, seed: d.seed, choice: 9 })).rejects.toThrow(/Invalid/);
  });

});
