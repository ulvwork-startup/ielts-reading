/**
 * Recomputes vocabulary profiles and difficulty estimates for all passages, and re-decides generated passages
 * that wait for review only because of the vocabulary check. Run after changing word lists or the formula.
 *   npm run content:reprofile
 */
import { createDb } from "../src/db/client";
import { reprofilePassages } from "../src/db/content";
import { runMigrations } from "../src/db/migrate";
import { decideStatus } from "../src/lib/generation/pipeline";

async function main() {
  const db = createDb();
  await runMigrations(db);
  const { updated, released } = await reprofilePassages(db, (passage, generation, estimate) =>
    decideStatus(passage, generation.verification, estimate),
  );
  console.log(`Re-profiled ${updated} passages.`);
  console.log(released.length ? `Released from review (vocabulary now fits the level): ${released.join(", ")}` : "No passages released from review.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
