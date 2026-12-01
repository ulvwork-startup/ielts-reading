import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { answerKey } from "@/lib/practice/grading";
import { MOCK_DURATION_MS, SUBMIT_GRACE_MS } from "@/lib/mock/mock";
import { comprehensionNumbers } from "@/lib/speed/speed";
import { createDb, type Db } from "./client";
import { getPassageBySlug } from "./content";
import { runMigrations } from "./migrate";
import { activeMock, getMock, mockMaterial, mockReview, saveMock, startMock, submitMock } from "./mock";
import { attempts, mockTests, skillScores, speedRecords } from "./schema";
import { seed } from "./seed";
import { checkScan, checkSkim, readingMaterial, recordReading, scanRound, skimRound, speedHistory } from "./speed";
import { buildScanDrill, buildSkimDrill } from "@/lib/speed/speed";
import { itemFor } from "./items";

let dir: string;
let db: Db;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "ielts-phase7-test-"));
  db = createDb(`file:${path.join(dir, "test.db").replace(/\\/g, "/")}`);
  await runMigrations(db);
  await seed(db, { includeBank: true });
}, 120_000);

afterAll(() => {
  db.$client.close();
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch {
    /* temp folder only */
  }
});

/** Correct answers for the whole mock, keyed 1–40. */
async function fullKey(row: Awaited<ReturnType<typeof startMock>>) {
  const out: Record<string, string | string[]> = {};
  for (const ref of row.passages) {
    const p = (await getPassageBySlug(db, ref.slug))!;
    for (const [n, v] of Object.entries(answerKey(p))) out[String(Number(n) + ref.offset)] = v;
  }
  return out;
}

describe("mock test", () => {
  const t0 = new Date("2026-12-01T09:00:00Z");

  it("starts with 3 rising passages and 40 questions numbered 1–40, without answers", async () => {
    const row = await startMock(db, "m1", { seed: 3, now: t0 });
    expect(row.deadlineAt.getTime() - t0.getTime()).toBe(MOCK_DURATION_MS);
    expect(row.passages.reduce((n, p) => n + p.marks, 0)).toBe(40);
    const material = await mockMaterial(db, row);
    const numbers = material.flatMap((p) => p.questionGroups.flatMap((g) => g.items.flatMap((i) => (g.type === "multiple_choice" ? Array.from({ length: g.selectCount }, (_, k) => i.number + k) : [i.number]))));
    expect(numbers).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    expect(material[0].band).toBeLessThan(material[2].band);
    expect(JSON.stringify(material)).not.toMatch(/"(answer|acceptedAnswers|evidence)"/);
  });

  it("saves answers and keeps the same deadline when the learner comes back", async () => {
    const row = (await activeMock(db, "m1", new Date(t0.getTime() + 10 * 60 * 1000)))!;
    await saveMock(db, "m1", { id: row.id, responses: { 1: "x", 2: "y" }, timing: { perQuestionMs: { 1: 30_000 }, perPassageMs: {} } }, new Date(t0.getTime() + 11 * 60 * 1000));
    const again = (await activeMock(db, "m1", new Date(t0.getTime() + 30 * 60 * 1000)))!;
    expect(again.id).toBe(row.id);
    expect(again.deadlineAt.getTime()).toBe(row.deadlineAt.getTime());
    expect(again.responses).toEqual({ 1: "x", 2: "y" });
  });

  it("scores a perfect test 40/40, band 9, and stores each passage as a mock attempt", async () => {
    const row = (await activeMock(db, "m1", t0))!;
    const done = await submitMock(db, "m1", { id: row.id, responses: await fullKey(row) }, new Date(t0.getTime() + 50 * 60 * 1000));
    expect(done).toMatchObject({ status: "submitted", score: 40, maxScore: 40, band: 9, autoSubmitted: false });
    const modes = await db.select({ mode: attempts.mode }).from(attempts).where(eq(attempts.userId, "m1"));
    expect(modes.filter((m) => m.mode === "mock")).toHaveLength(3);
    // Feeds the skill map.
    expect((await db.select().from(skillScores).where(eq(skillScores.userId, "m1"))).length).toBeGreaterThan(3);
    const review = await mockReview(db, "m1", row.id);
    expect(review.passages.flatMap((p) => p.items).every((i) => i.correct)).toBe(true);
    expect(review.passages[1].items[0].number).toBe(row.passages[1].offset + 1);
    // Saving after submitting is refused.
    await expect(saveMock(db, "m1", { id: row.id, responses: {} })).rejects.toThrow(/already submitted/);
  });

  it("submits automatically with the saved answers once time is up, ignoring late answers", async () => {
    const row = await startMock(db, "m2", { seed: 5, now: t0 });
    const key = await fullKey(row);
    const firstTen = Object.fromEntries(Object.entries(key).filter(([k]) => Number(k) <= 10));
    await saveMock(db, "m2", { id: row.id, responses: firstTen }, new Date(t0.getTime() + 20 * 60 * 1000));
    // Too late to save more.
    const late = new Date(row.deadlineAt.getTime() + SUBMIT_GRACE_MS + 1000);
    await expect(saveMock(db, "m2", { id: row.id, responses: key }, late)).rejects.toThrow(/Time is up/);
    // Coming back after the deadline submits what was saved.
    expect(await activeMock(db, "m2", late)).toBeNull();
    const done = await getMock(db, "m2", row.id, late);
    expect(done.status).toBe("submitted");
    expect(done.autoSubmitted).toBe(true);
    expect(done.score).toBe(10);
    expect(done.band).toBe(4);
  });

  it("does not let another learner open a test", async () => {
    const [row] = await db.select().from(mockTests).limit(1);
    await expect(getMock(db, "intruder", row.id)).rejects.toThrow(/not found/);
  });
});

describe("speed", () => {
  it("records a timed reading that counts only with comprehension", async () => {
    const m = (await readingMaterial(db, "s1", 11))!;
    expect(m.questions.flatMap((g) => g.items).length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(m.questions)).not.toMatch(/"(answer|acceptedAnswers|evidence)"/);
    const p = (await getPassageBySlug(db, m.slug))!;
    const key = answerKey(p);
    const nums = comprehensionNumbers(p, m.seed);
    const good = await recordReading(db, "s1", { slug: m.slug, seed: m.seed, kind: "wpm", roundsMs: [120_000], responses: Object.fromEntries(nums.map((n) => [n, key[n]])) });
    expect(good.counted).toBe(true);
    expect(good.rounds[0].wpm).toBe(Math.round(m.words / 2));
    const bad = await recordReading(db, "s1", { slug: m.slug, seed: m.seed, kind: "repeated", roundsMs: [90_000, 70_000], responses: {} });
    expect(bad.counted).toBe(false);
    expect(bad.rounds).toHaveLength(2);
    // Understood but impossibly fast: stored, not counted.
    const rushed = await recordReading(db, "s1", { slug: m.slug, seed: m.seed, kind: "wpm", roundsMs: [2000], responses: Object.fromEntries(nums.map((n) => [n, key[n]])) });
    expect(rushed).toMatchObject({ understood: true, counted: false, tooFast: true });
    const h = await speedHistory(db, "s1");
    expect(h.currentWpm).toBe(good.rounds[0].wpm); // the uncounted reads are left out
    expect((await db.select().from(speedRecords).where(eq(speedRecords.userId, "s1"))).length).toBe(4);
  });

  it("checks skimming and scanning on the server and updates the skill map", async () => {
    const skim = await skimRound(db, "s2", { size: 2, seed: 4 });
    expect(skim.length).toBe(2);
    expect(JSON.stringify(skim)).not.toMatch(/"correct"/);
    const f = (await itemFor(db, skim[0].questionId))!;
    const d = buildSkimDrill(f.passage, f.group, f.item, skim[0].seed)!;
    expect((await checkSkim(db, "s2", { questionId: skim[0].questionId, seed: skim[0].seed, choice: d.correct, ms: 9000 })).correct).toBe(true);

    const scan = await scanRound(db, "s2", { size: 2, seed: 4 });
    const g = (await itemFor(db, scan[0].questionId))!;
    const right = buildScanDrill(g.group, g.item)!.correctParagraph;
    expect((await checkScan(db, "s2", { questionId: scan[0].questionId, paragraph: right, ms: 12_000 })).correct).toBe(true);
    const wrongLabel = scan[0].paragraphs.find((p) => p.label !== right)!.label;
    expect(await checkScan(db, "s2", { questionId: scan[0].questionId, paragraph: wrongLabel, ms: 5000 })).toMatchObject({ correct: false, correctParagraph: right });

    const skills = await db.select().from(skillScores).where(and(eq(skillScores.userId, "s2")));
    expect(skills.map((s) => s.skill).sort()).toEqual(["skill:scanning", "skill:skimming"]);
  });
});
