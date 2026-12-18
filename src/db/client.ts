import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export const DEFAULT_DATABASE_URL = "file:data/local.db";

export function createDb(url: string = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL) {
  // Hosted libSQL (Turso, libsql://...) needs a token; local file URLs ignore it.
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });
  return drizzle(client, { schema });
}

export type Db = ReturnType<typeof createDb>;

// Reuse one client across hot reloads in development.
const globalForDb = globalThis as unknown as { __ieltsDb?: Db };

export function getDb(): Db {
  globalForDb.__ieltsDb ??= createDb();
  return globalForDb.__ieltsDb;
}
