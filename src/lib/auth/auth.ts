import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { claimLegacyData } from "../../db/accounts";
import { getDb, type Db } from "../../db/client";
import { account, ROLES, session, users, verification } from "../../db/schema";

/**
 * Accounts (Phase 10): Better Auth with email + password, one `users` table shared with the learner profile.
 * Server only. Pages and actions use src/lib/auth/session.ts; scripts may call createAuth(db) directly.
 */

// Development fallback only: deployments must set BETTER_AUTH_SECRET (see .env.example).
const DEV_SECRET = "dev-only-ielts-reading-secret-change-me-before-deploying-0123456789";

/** Hosts the app may be served from: localhost on any port, plus AUTH_ALLOWED_HOSTS (comma-separated). */
export function allowedHosts(): string[] {
  const extra = (process.env.AUTH_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean);
  return ["localhost:*", "127.0.0.1:*", ...extra];
}

export function createAuth(db: Db) {
  return betterAuth({
    secret: process.env.BETTER_AUTH_SECRET ?? DEV_SECRET,
    // Fallback: direct calls without a request (scripts, tests) and hosts outside the list.
    baseURL: { allowedHosts: allowedHosts(), protocol: "auto", fallback: process.env.BETTER_AUTH_URL ?? "http://localhost:3000" },
    database: drizzleAdapter(db, { provider: "sqlite", schema: { users, session, account, verification } }),
    emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
    user: {
      modelName: "users",
      fields: { name: "displayName" },
      additionalFields: {
        role: { type: "string", required: false, defaultValue: "student", input: true },
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    // The default (3 per 10 s per IP) blocks a class: 30 students sign up at once from one school IP.
    rateLimit: {
      customRules: {
        "/sign-up/email": { window: 60, max: 60 },
        "/sign-in/email": { window: 60, max: 60 },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const role = (user as { role?: string }).role ?? "student";
            if (!(ROLES as readonly string[]).includes(role)) throw new APIError("BAD_REQUEST", { message: "Unknown role" });
            const name = String(user.name ?? "").trim().slice(0, 60);
            if (!name) throw new APIError("BAD_REQUEST", { message: "Enter your name" });
            return { data: { ...user, name, role } };
          },
          // The first student account takes over the data the app stored before accounts existed.
          after: async (user) => {
            if ((user as { role?: string }).role === "student") await claimLegacyData(db, user.id);
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;

const globalForAuth = globalThis as unknown as { __ieltsAuth?: Auth };

export function getAuth(): Auth {
  globalForAuth.__ieltsAuth ??= createAuth(getDb());
  return globalForAuth.__ieltsAuth;
}
