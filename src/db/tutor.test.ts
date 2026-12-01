import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { beesInTheCity } from "@/content/seed/bees-in-the-city";
import type { ChatFn } from "@/lib/generation/openrouter";
import { TUTOR_DAILY_LIMIT } from "@/lib/tutor/tutor";
import { createDb, type Db } from "./client";
import { runMigrations } from "./migrate";
import { recordAttempt } from "./practice";
import { tutorMessages } from "./schema";
import { seed } from "./seed";
import { askTutor, tutorHistory, tutorUsage, TutorLimitError } from "./tutor";

let dir: string;
let db: Db;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "ielts-tutor-test-"));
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

/** A fake model that replies with a fixed text and reports a cost, and records what it was sent. */
function fake(reply: string, cost = 0.0003) {
  const sent: string[] = [];
  const chat: ChatFn = async (req) => {
    sent.push(req.messages.map((m) => m.content).join("\n"));
    return { content: reply, model: "fake/model", usage: { promptTokens: 1000, completionTokens: 60, cost } };
  };
  return { chat, sent };
}

const slug = beesInTheCity.slug;
// Q3 is a NOT GIVEN statement in "Bees in the City".
const q = { slug, number: 3 };

describe("AI tutor", () => {
  it("replaces a reply that gives the answer away before the learner answers, and logs the cost", async () => {
    const f = fake("The answer is NOT GIVEN, because the text never compares the two.");
    const r = await askTutor(db, "t1", { ...q, question: "What is the answer?" }, { chat: f.chat });
    expect(r.blocked).toBe(true);
    expect(r.afterAnswer).toBe(false);
    expect(r.reply).not.toMatch(/NOT GIVEN/);
    // The model was never told the answer.
    expect(f.sent[0]).not.toMatch(/Correct answer/);
    const rows = await db.select().from(tutorMessages).where(eq(tutorMessages.userId, "t1"));
    expect(rows.map((r) => r.role)).toEqual(["user", "assistant"]);
    expect(rows[1]).toMatchObject({ blocked: true, cost: 0.0003, model: "fake/model", promptTokens: 1000 });
  });

  it("lets a Socratic hint through", async () => {
    const r = await askTutor(db, "t1", { ...q, question: "Where should I look?" }, { chat: fake("Which paragraph talks about Europe and North America? Does it compare them?").chat });
    expect(r.blocked).toBe(false);
    expect((await tutorHistory(db, "t1", slug, 3)).length).toBe(4);
  });

  it("explains with the answer once the learner has answered", async () => {
    await recordAttempt(db, "t2", { slug, responses: { 3: "FALSE" }, confidence: {}, timeMs: {}, startedAt: Date.now() - 60_000 });
    const f = fake("It is NOT GIVEN: the text mentions both places but never compares them.");
    const r = await askTutor(db, "t2", { ...q, question: "Why was I wrong?" }, { chat: f.chat });
    expect(r).toMatchObject({ afterAnswer: true, blocked: false });
    expect(r.reply).toMatch(/NOT GIVEN/);
    expect(f.sent[0]).toMatch(/Correct answer: NOT GIVEN/);
    expect(f.sent[0]).toMatch(/The learner answered: FALSE/);
  });

  it("enforces the daily message limit", async () => {
    const day = new Date("2026-12-01T10:00:00");
    const f = fake("Look for the key words.", 0);
    for (let i = 0; i < TUTOR_DAILY_LIMIT; i++) await askTutor(db, "t3", { ...q, question: `q${i}` }, { chat: f.chat, now: day });
    await expect(askTutor(db, "t3", { ...q, question: "one more" }, { chat: f.chat, now: day })).rejects.toBeInstanceOf(TutorLimitError);
    expect((await tutorUsage(db, "t3", day)).remaining).toBe(0);
    // A new day resets it.
    expect((await tutorUsage(db, "t3", new Date("2026-12-02T09:00:00"))).remaining).toBe(TUTOR_DAILY_LIMIT);
  });

  it("reports total spending", async () => {
    const u = await tutorUsage(db, "t1");
    expect(u.totalCost).toBeCloseTo(0.0003 * 3, 6);
  });
});
