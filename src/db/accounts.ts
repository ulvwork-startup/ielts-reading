import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "./client";
import {
  attempts,
  coachSessions,
  errorLogs,
  lessonProgress,
  mockTests,
  placementTests,
  skillScores,
  speedRecords,
  studyPlans,
  tutorMessages,
  users,
  vocabCards,
  type Role,
} from "./schema";

/** The single profile the app used before accounts existed (Phases 1–9). */
export const LEGACY_USER_ID = "local";

/** Every table that stores learner data by user id (keep in sync with schema.ts). */
const LEARNER_TABLES = [
  attempts,
  skillScores,
  errorLogs,
  vocabCards,
  lessonProgress,
  placementTests,
  speedRecords,
  mockTests,
  studyPlans,
  tutorMessages,
  coachSessions,
] as const;

/**
 * Moves the legacy "local" learner's data (attempts, mastery, words, plans, sessions…) to a new account,
 * copies the profile (level, target band, exam date) and deletes the legacy row.
 * Runs once: after it, there is no legacy row left. Returns true when something was claimed.
 */
export async function claimLegacyData(db: Db, newUserId: string): Promise<boolean> {
  const [legacy] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, LEGACY_USER_ID), isNull(users.email)));
  if (!legacy || newUserId === LEGACY_USER_ID) return false;

  await db.transaction(async (tx) => {
    for (const table of LEARNER_TABLES)
      await tx.update(table).set({ userId: newUserId }).where(eq(table.userId, LEGACY_USER_ID));
    await tx
      .update(users)
      .set({
        track: legacy.track,
        targetBand: legacy.targetBand,
        examDate: legacy.examDate,
        level: legacy.level,
        levelStartAnswerId: legacy.levelStartAnswerId,
      })
      .where(eq(users.id, newUserId));
    await tx.delete(users).where(eq(users.id, LEGACY_USER_ID));
  });
  return true;
}

export type AccountUser = { id: string; name: string; email: string | null; role: Role };

export async function getAccount(db: Db, userId: string): Promise<AccountUser | null> {
  const [u] = await db
    .select({ id: users.id, name: users.displayName, email: users.email, role: users.role })
    .from(users)
    .where(eq(users.id, userId));
  return u ?? null;
}
