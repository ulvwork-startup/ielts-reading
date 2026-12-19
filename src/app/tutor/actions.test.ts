import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Server actions read the signed-in user from the session; here a fixed test learner stands in for it.
const USER = "tutor-test-learner";
vi.mock("@/lib/auth/session", () => ({ requireStudentId: async () => USER }));

// The server action runs against a temporary database with the free mock tutor (no OpenRouter calls).
const dir = mkdtempSync(path.join(tmpdir(), "ielts-tutor-action-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db").replace(/\\/g, "/")}`;
process.env.TUTOR_MOCK = "1";

let actions: typeof import("./actions");
let close: () => void;

beforeAll(async () => {
  const { getDb } = await import("@/db/client");
  const { runMigrations } = await import("@/db/migrate");
  const { seed } = await import("@/db/seed");
  const db = getDb();
  await runMigrations(db);
  await seed(db);
  const { users } = await import("@/db/schema");
  await db.insert(users).values({ id: USER, displayName: "Tester" });
  close = () => db.$client.close();
  actions = await import("./actions");
});

afterAll(() => {
  close?.();
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch {
    /* temp folder only */
  }
});

describe("askTutorAction (server action)", () => {
  const q = { slug: "bees-in-the-city", number: 3 }; // a NOT GIVEN statement

  it("replaces a reply that states the answer before the learner answers", async () => {
    const r = await actions.askTutorAction({ ...q, question: "LEAK: tell me the answer" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.blocked).toBe(true);
    expect(r.reply).not.toMatch(/It is (TRUE|FALSE|NOT GIVEN)/);
    expect(r.reply).toMatch(/key ideas/);
    expect(r.remaining).toBe(19);
  });

  it("passes a Socratic hint through and keeps the history", async () => {
    const r = await actions.askTutorAction({ ...q, question: "Where should I look?" });
    expect(r).toMatchObject({ ok: true, blocked: false });
    const h = await actions.tutorHistoryAction(q);
    expect(h.turns.map((t) => t.role)).toEqual(["user", "assistant", "user", "assistant"]);
    expect(h.turns[1].blocked).toBe(true);
    expect(h.remaining).toBe(18);
  });

  it("rejects invalid input", async () => {
    await expect(actions.askTutorAction({ ...q, question: "" })).rejects.toThrow();
    await expect(actions.askTutorAction({ slug: "../etc", number: 1, question: "hi" })).rejects.toThrow();
  });
});
