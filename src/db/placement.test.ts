import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { answerKey } from "@/lib/practice/grading";
import { PLACEMENT_RULES } from "@/lib/placement/cat";
import { createDb, type Db } from "./client";
import { getPassageBySlug } from "./content";
import { runMigrations } from "./migrate";
import {
  activePlacement,
  bankItems,
  calibrateBank,
  latestPlacement,
  startPlacement,
  submitPlacementStep,
  type PlacementResult,
} from "./placement";
import { recordAttempt } from "./practice";
import { getLevel, getPath, getSkillMap, recommendPassages, setLevel } from "./progress";
import { attempts, placementTests, questions } from "./schema";
import { seed } from "./seed";

let dir: string;
let db: Db;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "ielts-placement-test-"));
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

/** Answers every set of a test: correctly, or leaving everything blank. */
async function runTest(userId: string, mode: "correct" | "blank", seedValue: number): Promise<PlacementResult> {
  const test = await startPlacement(db, userId, seedValue);
  let current = test.current!;
  for (let step = 1; step <= PLACEMENT_RULES.maxSteps; step++) {
    const passage = (await getPassageBySlug(db, current.slug))!;
    const key = answerKey(passage);
    const numbers = passage.questionGroups[current.groupIndex].items.map((i) => i.number);
    const responses = mode === "correct" ? Object.fromEntries(numbers.map((n) => [n, key[n]])) : {};
    const out = await submitPlacementStep(db, userId, { testId: test.id, slug: current.slug, groupIndex: current.groupIndex, responses, confidence: {}, timeMs: {} });
    if (out.done) return out.result;
    current = (await activePlacement(db, userId))!.current!;
    expect(out.material.passage.slug).toBe(current.slug);
    // The browser only ever gets the public group: no answers or evidence.
    expect(JSON.stringify(out.material)).not.toMatch(/"(answer|acceptedAnswers|evidence)"/);
  }
  throw new Error("test did not finish within maxSteps");
}

describe("bank items", () => {
  it("gives every approved item a prior difficulty that rises with the passage band", async () => {
    const items = await bankItems(db);
    expect(items.length).toBeGreaterThan(500);
    expect(items.every((i) => Number.isFinite(i.b) && !i.calibrated)).toBe(true);
    const mean = (band: number) => {
      const xs = items.filter((i) => i.band === band).map((i) => i.b);
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    };
    expect(mean(8.5)).toBeGreaterThan(mean(6));
    expect(mean(6)).toBeGreaterThan(mean(4));
  });
});

describe("placement test", () => {
  it("places a learner who answers everything correctly high, saves the result and starts the path", async () => {
    const r = await runTest("strong", "correct", 11);
    expect(r.band).toBeGreaterThanOrEqual(8);
    expect(["C1", "C2"]).toContain(r.cefr);
    expect(r.steps.length).toBeGreaterThanOrEqual(PLACEMENT_RULES.minSteps);
    expect(r.score).toBe(r.maxScore);
    // The test climbed: later sets come from harder passages.
    expect(r.steps.at(-1)!.band).toBeGreaterThan(r.steps[0].band);
    expect(new Set(r.steps.map((s) => s.slug)).size).toBe(r.steps.length);

    const saved = await latestPlacement(db, "strong");
    expect(saved?.band).toBe(r.band);
    expect(saved?.status).toBe("completed");
    expect(await getLevel(db, "strong")).toBe(r.level);
    const modes = await db.select({ mode: attempts.mode }).from(attempts).where(eq(attempts.userId, "strong"));
    expect(modes.every((m) => m.mode === "placement")).toBe(true);
  });

  it("places a learner who leaves everything blank at the bottom", async () => {
    const r = await runTest("weak", "blank", 12);
    expect(r.band).toBeLessThanOrEqual(4.5);
    expect(r.cefr === "A2" || r.cefr === "B1").toBe(true);
    expect(r.steps.at(-1)!.band).toBeLessThanOrEqual(r.steps[0].band);
    expect(await getLevel(db, "weak")).toBe(4);
    // Placement answers feed the skill map.
    const map = await getSkillMap(db, "weak");
    expect(map.types.some((t) => t.attempts > 0)).toBe(true);
    expect(map.weakestType).not.toBeNull();
  });

  it("rejects answers for a set that is not the current one", async () => {
    const test = await startPlacement(db, "cheater", 5);
    await expect(
      submitPlacementStep(db, "cheater", { testId: test.id, slug: "bees-in-the-city", groupIndex: 9, responses: {}, confidence: {}, timeMs: {} }),
    ).rejects.toThrow(/current/);
  });

  it("abandons an unfinished test when a new one starts", async () => {
    const first = await startPlacement(db, "restarter", 1);
    const second = await startPlacement(db, "restarter", 2);
    const [old] = await db.select().from(placementTests).where(eq(placementTests.id, first.id));
    expect(old.status).toBe("abandoned");
    expect((await activePlacement(db, "restarter"))?.id).toBe(second.id);
  });
});

describe("level path", () => {
  it("unlocks the next level after mastery at the current band", async () => {
    await setLevel(db, "climber", 4);
    const recs = await recommendPassages(db, "climber", { level: 4, limit: 3 });
    expect(recs).toHaveLength(3);
    expect(recs.every((r) => r.difficulty === 4)).toBe(true);

    let change = null;
    for (const rec of recs) {
      const passage = (await getPassageBySlug(db, rec.slug))!;
      const res = await recordAttempt(db, "climber", { slug: rec.slug, responses: answerKey(passage), confidence: {}, timeMs: {}, startedAt: Date.now() - 60_000 });
      change ??= res.levelChange ?? null;
    }
    expect(change).toEqual({ from: 4, to: 4.5 });
    const path = await getPath(db, "climber");
    expect(path.level).toBe(4.5);
    expect(path.levels.find((l) => l.band === 4)?.state).toBe("done");
    expect(path.levels.find((l) => l.band === 5)?.state).toBe("locked");

    // Practised passages are not recommended again; the new level is.
    const next = await recommendPassages(db, "climber", { level: 4.5, limit: 6 });
    expect(next.every((r) => r.difficulty === 4.5)).toBe(true);
    expect(next.some((r) => recs.some((x) => x.slug === r.slug))).toBe(false);
  });

  it("counts only answers given since the level started and never skips a level", async () => {
    const solve = async (userId: string, slug: string) => {
      const passage = (await getPassageBySlug(db, slug))!;
      return recordAttempt(db, userId, { slug, responses: answerKey(passage), confidence: {}, timeMs: {}, startedAt: Date.now() - 60_000 });
    };
    // Earlier perfect work at bands 4 and 4.5, before the learner is on the path.
    const at4 = await recommendPassages(db, "skipper", { level: 4, limit: 6 });
    const at45 = await recommendPassages(db, "skipper", { level: 4.5, limit: 3 });
    for (const r of [...at4.slice(0, 2), ...at45]) await solve("skipper", r.slug);

    await setLevel(db, "skipper", 4);
    expect((await getPath(db, "skipper")).status?.counted).toBe(0);

    let change = null;
    for (const r of at4.slice(2, 5)) change ??= (await solve("skipper", r.slug)).levelChange ?? null;
    expect(change).toEqual({ from: 4, to: 4.5 });
    // Band 4.5 was "mastered" before, but those answers predate the level: no jump to 5.0.
    expect(await getLevel(db, "skipper")).toBe(4.5);
    expect((await getPath(db, "skipper")).status?.counted).toBe(0);
  });

  it("does not unlock with low accuracy", async () => {
    await setLevel(db, "struggler", 5);
    const recs = await recommendPassages(db, "struggler", { level: 5, limit: 2 });
    for (const rec of recs) await recordAttempt(db, "struggler", { slug: rec.slug, responses: {}, confidence: {}, timeMs: {}, startedAt: Date.now() - 60_000 });
    const path = await getPath(db, "struggler");
    expect(path.level).toBe(5);
    expect(path.status?.accuracy).toBe(0);
    expect(path.status?.mastered).toBe(false);
  });

  it("recommends the weakest type first at the learner's level", async () => {
    const recs = await recommendPassages(db, "nobody", { level: 6, focusType: "matching_headings", limit: 3 });
    expect(recs[0].difficulty).toBe(6);
    expect(recs[0].questionTypes).toContain("matching_headings");
  });
});

describe("calibration", () => {
  it("writes calibrated difficulties for items with enough answers", async () => {
    const r = await calibrateBank(db, { minResponses: 2 });
    expect(r.responses).toBeGreaterThan(0);
    expect(r.calibrated).toBeGreaterThan(0);
    const calibrated = await db.select({ d: questions.difficulty }).from(questions);
    expect(calibrated.filter((q) => q.d !== null)).toHaveLength(r.calibrated);
    const items = await bankItems(db);
    expect(items.filter((i) => i.calibrated)).toHaveLength(r.calibrated);
  });
});
