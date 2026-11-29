import { loadBank } from "../content/bank";
import { SEED_PASSAGES } from "../content/seed";
import { createDb, DEFAULT_DATABASE_URL, type Db } from "./client";
import { upsertPassage } from "./content";
import { LOCAL_USER_ID } from "./practice";
import { users } from "./schema";

export async function seed(db: Db, opts: { includeBank?: boolean } = {}) {
  await db.insert(users).values({ id: LOCAL_USER_ID, displayName: "Learner" }).onConflictDoNothing();
  for (const passage of SEED_PASSAGES) await upsertPassage(db, passage);
  if (opts.includeBank) {
    for (const entry of loadBank())
      await upsertPassage(db, entry.passage, { status: entry.status, generation: entry.generation ?? undefined });
  }
}

// CLI: npm run db:seed
if (process.argv[1]?.replace(/\\/g, "/").endsWith("src/db/seed.ts")) {
  const url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  // The e2e database gets only the hand-written passages; normal databases also get the generated bank.
  const includeBank = !process.argv.includes("--no-bank");
  seed(createDb(url), { includeBank }).then(
    () =>
      console.log(
        `Seeded ${SEED_PASSAGES.length} hand-written${includeBank ? ` + ${loadBank().length} generated` : ""} passages into ${url}`,
      ),
    (err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    },
  );
}
