/**
 * Sets a new password for an account (there is no email reset yet). Signs the account out everywhere.
 *
 *   npm run auth:set-password -- <email> <new password>
 *   DATABASE_URL=file:data/preview.db npm run auth:set-password -- <email> <new password>
 */
import { createDb, DEFAULT_DATABASE_URL } from "../src/db/client";
import { setPassword } from "../src/lib/auth/admin";
import { createAuth } from "../src/lib/auth/auth";

async function main() {
  const [email, password] = process.argv.slice(2);
  if (!email || !password) throw new Error("Usage: npm run auth:set-password -- <email> <new password>");
  const url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  const db = createDb(url);
  const u = await setPassword(createAuth(db), db, email, password);
  console.log(`New password set for ${u.name} (${u.role}) in ${url}. Old sessions were signed out.`);
  db.$client.close();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
