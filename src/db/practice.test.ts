import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { beesInTheCity } from "@/content/seed/bees-in-the-city";
import { answerKey } from "@/lib/practice/grading";
import { createDb, type Db } from "./client";
import { runMigrations } from "./migrate";
import { getSkillScores, listMistakes, LOCAL_USER_ID, recordAttempt, saveReflection } from "./practice";
import { answers, attempts, errorLogs, skillScores } from "./schema";
import { seed } from "./seed";

let dir: string;
let db: Db;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "ielts-practice-test-"));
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

const base = { slug: beesInTheCity.slug, confidence: {}, timeMs: {}, startedAt: Date.now() - 60_000 };

describe("recordAttempt", () => {
  it("stores a perfect attempt with no error log entries", async () => {
    const result = await recordAttempt(db, LOCAL_USER_ID, { ...base, responses: answerKey(beesInTheCity) });
    expect(result.score).toBe(16);
    expect(result.maxScore).toBe(16);
    expect(result.items.every((i) => i.correct && i.errorType === null && i.tip === null)).toBe(true);
    const logs = await db.select().from(errorLogs).where(eq(errorLogs.userId, LOCAL_USER_ID));
    expect(logs).toHaveLength(0);
    const [attempt] = await db.select().from(attempts).where(eq(attempts.id, result.attemptId));
    expect(attempt.score).toBe(16);
    expect(result.durationMs).toBeGreaterThanOrEqual(59_000);
  });

  it("logs wrong answers with a guessed error type, confidence and time", async () => {
    const responses = { ...answerKey(beesInTheCity), 3: "FALSE", 9: "little nectar" };
    delete (responses as Record<number, unknown>)[15];
    const result = await recordAttempt(db, LOCAL_USER_ID, {
      ...base,
      responses,
      confidence: { 3: 3, 9: 1 },
      timeMs: { 3: 42_000 },
    });
    expect(result.score).toBe(13);
    const wrong = result.items.filter((i) => !i.correct);
    expect(wrong.map((w) => [w.number, w.errorType])).toEqual([
      [3, "strategy"],
      [9, "attention"],
      [15, "time"],
    ]);
    expect(wrong[0].tip).toMatch(/NOT GIVEN/);
    expect(wrong[0].prompt).toBe("Urban beekeeping is more popular in Europe than in North America.");

    const [row] = await db.select().from(answers).where(eq(answers.id, wrong[0].answerId));
    expect(row.confidence).toBe(3);
    expect(row.timeMs).toBe(42_000);
    expect(row.isCorrect).toBe(false);
  });

  it("updates mastery per question type and sub-skill", async () => {
    const scores = await getSkillScores(db, LOCAL_USER_ID);
    const tfng = scores.find((s) => s.skill === "true_false_not_given");
    expect(tfng?.attemptsCount).toBe(8); // 4 items x 2 attempts
    expect(tfng!.mastery).toBeGreaterThan(0.5);
    expect(tfng!.mastery).toBeLessThan(1);
    expect(scores.some((s) => s.skill === "skill:paraphrase")).toBe(true);
  });

  it("rejects unknown passages", async () => {
    await expect(recordAttempt(db, LOCAL_USER_ID, { ...base, slug: "nope", responses: {} })).rejects.toThrow(
      /Unknown passage/,
    );
  });
});

describe("reflection and mistakes", () => {
  it("saves the learner's reason and explanation and lists mistakes", async () => {
    const mistakes = await listMistakes(db, LOCAL_USER_ID);
    expect(mistakes).toHaveLength(3);
    const q9 = mistakes.find((m) => m.number === 9)!;
    expect(q9.response).toBe("little nectar");
    expect(q9.correctAnswer).toBe("nectar");
    expect(q9.prompt).toContain("_____");

    const [log] = await db.select().from(errorLogs).where(eq(errorLogs.id, q9.id));
    await saveReflection(db, LOCAL_USER_ID, {
      answerId: log.answerId,
      errorType: "vocabulary",
      explanation: "  I wrote two words but only one was allowed.  ",
    });
    const [updated] = await db
      .select()
      .from(errorLogs)
      .where(and(eq(errorLogs.id, q9.id), eq(errorLogs.userId, LOCAL_USER_ID)));
    expect(updated.errorType).toBe("vocabulary");
    expect(updated.note).toBe("I wrote two words but only one was allowed.");
    const [answer] = await db.select().from(answers).where(eq(answers.id, log.answerId));
    expect(answer.selfExplanation).toBe("I wrote two words but only one was allowed.");
  });

  it("refuses to update another user's answer", async () => {
    const [anyAnswer] = await db.select().from(answers).limit(1);
    await expect(
      saveReflection(db, "someone-else", { answerId: anyAnswer.id, errorType: "time", explanation: "x" }),
    ).rejects.toThrow(/not found/);
  });

  it("keeps skill scores per user", async () => {
    const others = await db.select().from(skillScores).where(eq(skillScores.userId, "someone-else"));
    expect(others).toHaveLength(0);
  });
});

describe("spaced retry of mistakes (feature 13)", () => {
  it("brings a mistake back after a day and clears it once answered right", async () => {
    const user = "retry-user";
    const wrong = { ...answerKey(beesInTheCity), 1: "NOT_GIVEN" };
    await recordAttempt(db, user, { ...base, responses: wrong });
    const [log] = await db.select().from(errorLogs).where(and(eq(errorLogs.userId, user)));
    expect(log.nextReviewAt!.getTime() - log.createdAt.getTime()).toBeGreaterThanOrEqual(23 * 3600 * 1000);
    await recordAttempt(db, user, { ...base, responses: answerKey(beesInTheCity) });
    const after = await db.select().from(errorLogs).where(eq(errorLogs.userId, user));
    expect(after.every((l) => l.nextReviewAt === null)).toBe(true);
  });
});
