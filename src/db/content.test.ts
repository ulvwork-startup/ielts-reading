import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SEED_PASSAGES } from "@/content/seed";
import { beesInTheCity } from "@/content/seed/bees-in-the-city";
import { createDb, type Db } from "./client";
import { getPassageBySlug, listPassages, setPassageStatus, upsertPassage } from "./content";
import { runMigrations } from "./migrate";
import { seed } from "./seed";

// A real SQLite file in a temp folder (libsql transactions need a file, not :memory:).
let dir: string;
let db: Db;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "ielts-db-test-"));
  db = createDb(`file:${path.join(dir, "test.db").replace(/\\/g, "/")}`);
  await runMigrations(db);
  await seed(db);
});

afterAll(() => {
  db.$client.close();
  try {
    // Windows may hold the SQLite file briefly after close; retry, then leave it to the OS temp cleanup.
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch {
    /* temp folder only */
  }
});

describe("database content", () => {
  it("lists every seed passage, easiest first", async () => {
    const list = await listPassages(db);
    expect(list.map((p) => p.slug)).toEqual(
      [...SEED_PASSAGES].sort((a, b) => a.difficulty - b.difficulty).map((p) => p.slug),
    );
    expect(list[0].questionCount).toBe(16);
    expect(list[0].wordCount).toBeGreaterThan(300);
  });

  it.each(SEED_PASSAGES.map((p) => [p.slug, p] as const))("%s round-trips unchanged", async (slug, original) => {
    const stored = await getPassageBySlug(db, slug);
    expect(stored).not.toBeNull();
    const { id, wordCount, status, ...rest } = stored!;
    expect(id).toBeGreaterThan(0);
    expect(wordCount).toBeGreaterThan(0);
    expect(status).toBe("approved");
    expect(rest).toEqual(original);
  });

  it("re-seeding replaces passages instead of duplicating them", async () => {
    await seed(db);
    expect(await listPassages(db)).toHaveLength(SEED_PASSAGES.length);
  });

  it("refuses to store a passage that fails validation", async () => {
    const broken = structuredClone(beesInTheCity);
    broken.slug = "broken-passage";
    broken.questionGroups[0].items[0].evidence[0].quote = "not in the text";
    await expect(upsertPassage(db, broken)).rejects.toThrow(/failed validation/);
    expect(await getPassageBySlug(db, "broken-passage")).toBeNull();
  });

  it("stores a vocabulary profile and difficulty estimate for every passage", async () => {
    const list = await listPassages(db);
    for (const p of list) {
      expect(p.lexicalProfile?.tokens).toBeGreaterThan(300);
      expect(p.estimatedDifficulty).toBeGreaterThanOrEqual(4);
    }
  });

  it("hides passages that are not approved from learners", async () => {
    const draft = structuredClone(beesInTheCity);
    draft.slug = "draft-passage";
    await upsertPassage(db, draft, { status: "needs_review" });
    expect(await getPassageBySlug(db, "draft-passage")).toBeNull();
    expect((await getPassageBySlug(db, "draft-passage", { includeUnapproved: true }))?.status).toBe("needs_review");
    expect((await listPassages(db)).map((p) => p.slug)).not.toContain("draft-passage");
    expect((await listPassages(db, { status: "needs_review" })).map((p) => p.slug)).toEqual(["draft-passage"]);

    await setPassageStatus(db, "draft-passage", "approved");
    expect(await getPassageBySlug(db, "draft-passage")).not.toBeNull();
    await setPassageStatus(db, "draft-passage", "rejected");
    expect(await getPassageBySlug(db, "draft-passage")).toBeNull();
  });

  it("returns null for an unknown slug", async () => {
    expect(await getPassageBySlug(db, "does-not-exist")).toBeNull();
  });
});
