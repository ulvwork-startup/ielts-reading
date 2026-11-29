import { mkdirSync } from "node:fs";
import { migrate } from "drizzle-orm/libsql/migrator";
import { createDb, DEFAULT_DATABASE_URL, type Db } from "./client";

export const MIGRATIONS_FOLDER = "drizzle";

export async function runMigrations(db: Db) {
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
}

// CLI: npm run db:migrate
if (process.argv[1]?.replace(/\\/g, "/").endsWith("src/db/migrate.ts")) {
  const url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  if (url.startsWith("file:data/")) mkdirSync("data", { recursive: true });
  runMigrations(createDb(url)).then(
    () => console.log(`Migrations applied to ${url}`),
    (err) => {
      console.error(err);
      process.exit(1);
    },
  );
}
