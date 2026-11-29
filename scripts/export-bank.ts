/**
 * Exports every AI-generated passage (any status) from the database to src/content/bank/<slug>.json,
 * so the bank is versioned in git and `npm run db:seed` can restore it.
 *   npm run content:export
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createDb } from "../src/db/client";
import { getPassageBySlug, listPassages } from "../src/db/content";

async function main() {
  const db = createDb();
  const dir = path.join("src", "content", "bank");
  mkdirSync(dir, { recursive: true });
  const rows = (await listPassages(db, { status: "all" })).filter((p) => p.source === "ai_generated");
  for (const row of rows) {
    const passage = await getPassageBySlug(db, row.slug, { includeUnapproved: true });
    if (!passage) continue;
    const content = {
      slug: passage.slug,
      title: passage.title,
      track: passage.track,
      difficulty: passage.difficulty,
      topic: passage.topic,
      source: passage.source,
      paragraphs: passage.paragraphs,
      questionGroups: passage.questionGroups,
    };
    writeFileSync(
      path.join(dir, `${row.slug}.json`),
      JSON.stringify({ status: passage.status, generation: row.generation, passage: content }, null, 2) + "\n",
    );
  }
  console.log(`Exported ${rows.length} generated passages to ${dir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
