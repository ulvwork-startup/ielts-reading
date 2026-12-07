/**
 * Brings question wording and numbering in an existing database up to date with the seed and bank files,
 * in place, so learners' history is kept (db:seed would delete it through the cascade).
 *   npm run content:sync              dry run: lists what would change
 *   npm run content:sync -- --write   applies it (copies the DB file to <name>.before-sync.db first)
 * Uses DATABASE_URL (default data/local.db). Passages whose text, answers or evidence changed are skipped and listed.
 */
import { copyFileSync, existsSync } from "node:fs";
import { loadBank } from "../src/content/bank";
import { SEED_PASSAGES } from "../src/content/seed";
import { createDb, DEFAULT_DATABASE_URL } from "../src/db/client";
import { updateQuestionsInPlace } from "../src/db/content";

async function main() {
  const url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  const write = process.argv.includes("--write");
  const file = url.replace(/^file:/, "");
  if (write && existsSync(file)) {
    const backup = file.replace(/\.db$/, ".before-sync.db");
    copyFileSync(file, backup);
    console.log(`Backup: ${backup}`);
  }
  const passages = [...SEED_PASSAGES, ...loadBank().map((b) => b.passage)];
  const db = createDb(url);
  const result: Record<string, string[]> = {};
  for (const p of passages) {
    // Dry run: do the work inside a transaction that is always rolled back.
    let outcome: string;
    if (write) outcome = await updateQuestionsInPlace(db, p);
    else {
      outcome = "unchanged";
      await db
        .transaction(async (tx) => {
          outcome = await updateQuestionsInPlace(tx as unknown as typeof db, p);
          tx.rollback();
        })
        .catch(() => {});
    }
    (result[outcome] ??= []).push(p.slug);
  }
  for (const [outcome, slugs] of Object.entries(result)) {
    console.log(`${outcome}: ${slugs.length}`);
    if (outcome !== "unchanged" && outcome !== "missing") for (const s of slugs) console.log(`  ${s}`);
  }
  if (!write) console.log("Dry run. Add -- --write to apply.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
