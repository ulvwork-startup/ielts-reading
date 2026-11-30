import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nightTrains } from "@/content/seed/night-trains";
import { QUESTION_TYPES } from "@/lib/content/schema";
import { answerKey } from "@/lib/practice/grading";
import { createDb, type Db } from "./client";
import { applyLessonEvent, getLessonProgress, groupMaterial, groupRefs, lessonHint, typeMastery } from "./lessons";
import { runMigrations } from "./migrate";
import { LOCAL_USER_ID, recordAttempt } from "./practice";
import { answers, attempts } from "./schema";
import { seed } from "./seed";

let dir: string;
let db: Db;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "ielts-lessons-test-"));
  db = createDb(`file:${path.join(dir, "test.db").replace(/\\/g, "/")}`);
  await runMigrations(db);
  await seed(db, { includeBank: true });
});

afterAll(() => {
  db.$client.close();
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch {
    /* temp folder only */
  }
});

describe("lesson material", () => {
  it("has at least three question groups for every type (example, guided, independent)", async () => {
    for (const t of QUESTION_TYPES) expect((await groupRefs(db, t)).length, t).toBeGreaterThanOrEqual(3);
  });

  it("sends one group without answers", async () => {
    const [ref] = await groupRefs(db, "summary_completion");
    const m = (await groupMaterial(db, ref))!;
    expect(m.group.type).toBe("summary_completion");
    expect(JSON.stringify(m.group)).not.toMatch(/"acceptedAnswers"|"answer"\s*:|"evidence"/);
    expect(m.passage.paragraphs.length).toBeGreaterThan(2);
  });

  it("gives two levels of hints, and a strategy hint for NOT GIVEN", async () => {
    const h1 = await lessonHint(db, "bees-in-the-city", 1, 1);
    expect(h1).toMatchObject({ level: 1, paragraph: "A" });
    expect(h1.quote).toBeUndefined();
    const h2 = await lessonHint(db, "bees-in-the-city", 1, 2);
    expect(h2.quote).toBe("Most wild bees are solitary.");
    const ng = await lessonHint(db, "bees-in-the-city", 3, 2); // NOT_GIVEN item
    expect(ng.quote).toBeUndefined();
    expect(ng.message).toMatch(/confirm or contradict|not given/i);
  });
});

describe("lesson progress", () => {
  it("starts every lesson at the worked example and stores progress", async () => {
    const before = await getLessonProgress(db, LOCAL_USER_ID);
    expect(before).toHaveLength(14);
    expect(before.every((p) => p.stage === "example")).toBe(true);

    await applyLessonEvent(db, LOCAL_USER_ID, "matching_headings", { kind: "example_done" });
    await applyLessonEvent(db, LOCAL_USER_ID, "matching_headings", { kind: "guided_done" });
    await applyLessonEvent(db, LOCAL_USER_ID, "matching_headings", { kind: "independent_result", score: 0.5 });
    let p = (await getLessonProgress(db, LOCAL_USER_ID)).find((x) => x.type === "matching_headings")!;
    expect(p).toMatchObject({ stage: "independent", attempts: 1, bestScore: 0.5 });

    await applyLessonEvent(db, LOCAL_USER_ID, "matching_headings", { kind: "independent_result", score: 1 });
    p = (await getLessonProgress(db, LOCAL_USER_ID)).find((x) => x.type === "matching_headings")!;
    expect(p).toMatchObject({ stage: "passed", attempts: 2, bestScore: 1 });
  });
});

describe("partial and item-by-item attempts", () => {
  const sub = { slug: nightTrains.slug, responses: answerKey(nightTrains), confidence: {}, timeMs: {}, startedAt: Date.now() };

  it("grades only the requested group and updates mastery for that type only", async () => {
    const res = await recordAttempt(db, LOCAL_USER_ID, sub, { mode: "lesson", numbers: [9, 10, 11] });
    expect(res.items.map((i) => i.number)).toEqual([9, 10, 11]);
    expect(res.maxScore).toBe(3);
    const mastery = await typeMastery(db, LOCAL_USER_ID);
    expect(mastery.get("table_completion")).toBe(1);
    expect(mastery.has("matching_information")).toBe(false);
  });

  it("adds items to one attempt and keeps its totals, storing justifications", async () => {
    const first = await recordAttempt(db, LOCAL_USER_ID, sub, { mode: "lesson", numbers: [1] });
    const second = await recordAttempt(
      db,
      LOCAL_USER_ID,
      { ...sub, responses: { 2: "A" } },
      { mode: "lesson", numbers: [2], attemptId: first.attemptId, justifications: { 2: "Paragraph B mentions critics." } },
    );
    expect(second.attemptId).toBe(first.attemptId);
    const [a] = await db.select().from(attempts).where(eq(attempts.id, first.attemptId));
    expect(a).toMatchObject({ mode: "lesson", score: 1, maxScore: 2 });
    const rows = await db.select().from(answers).where(eq(answers.attemptId, first.attemptId));
    expect(rows.find((r) => r.selfExplanation)?.selfExplanation).toBe("Paragraph B mentions critics.");
  });

  it("refuses to append to someone else's attempt or an unknown question", async () => {
    const mine = await recordAttempt(db, LOCAL_USER_ID, sub, { mode: "lesson", numbers: [1] });
    await expect(recordAttempt(db, "other-user", sub, { numbers: [1], attemptId: mine.attemptId })).rejects.toThrow(/Attempt not found/);
    await expect(recordAttempt(db, LOCAL_USER_ID, sub, { numbers: [99] })).rejects.toThrow(/Unknown question/);
  });
});
