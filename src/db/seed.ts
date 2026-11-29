import { SEED_PASSAGES } from "../content/seed";
import { createDb, DEFAULT_DATABASE_URL, type Db } from "./client";
import { upsertPassage } from "./content";
import { LOCAL_USER_ID } from "./practice";
import { users } from "./schema";

export async function seed(db: Db) {
  await db.insert(users).values({ id: LOCAL_USER_ID, displayName: "Learner" }).onConflictDoNothing();
  for (const passage of SEED_PASSAGES) await upsertPassage(db, passage);
}

// CLI: npm run db:seed
if (process.argv[1]?.replace(/\\/g, "/").endsWith("src/db/seed.ts")) {
  const url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  seed(createDb(url)).then(
    () => console.log(`Seeded ${SEED_PASSAGES.length} passages into ${url}`),
    (err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    },
  );
}
