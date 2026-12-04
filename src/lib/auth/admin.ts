import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { account, session, users } from "../../db/schema";
import type { Auth } from "./auth";

/**
 * Sets a new password for an account and signs it out everywhere (no email reset yet; used by
 * `npm run auth:set-password`). Returns the account's name and role.
 */
export async function setPassword(auth: Auth, db: Db, email: string, password: string) {
  if (password.length < 8) throw new Error("The password needs at least 8 characters.");
  const [u] = await db
    .select({ id: users.id, name: users.displayName, role: users.role })
    .from(users)
    .where(eq(users.email, email.trim().toLowerCase()));
  if (!u) throw new Error("No account with this email.");
  const hash = await (await auth.$context).password.hash(password);
  const updated = await db
    .update(account)
    .set({ password: hash, updatedAt: new Date() })
    .where(and(eq(account.userId, u.id), eq(account.providerId, "credential")))
    .returning({ id: account.id });
  if (updated.length === 0) throw new Error("This account has no password sign-in.");
  await db.delete(session).where(eq(session.userId, u.id));
  return u;
}
