import { and, eq } from "drizzle-orm";
import { updateMastery } from "../lib/practice/mastery";
import type { Db } from "./client";
import { getPassageBySlug } from "./content";
import { passages, questionGroups, questions, skillScores, users } from "./schema";

/** The approved passage, group and item behind a question id (for drills rebuilt on the server). */
export async function itemFor(db: Db, questionId: number) {
  const [row] = await db
    .select({ slug: passages.slug, number: questions.number, status: passages.status })
    .from(questions)
    .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
    .innerJoin(passages, eq(questionGroups.passageId, passages.id))
    .where(eq(questions.id, questionId));
  if (!row || row.status !== "approved") return null;
  const passage = await getPassageBySlug(db, row.slug);
  if (!passage) return null;
  for (const group of passage.questionGroups) {
    const item = group.items.find((i) => i.number === row.number);
    if (item) return { passage, group, item };
  }
  return null;
}

/** One observation (0..1) for a skill-map key such as "skill:scanning" (feature 2). */
export async function bumpSkill(db: Db, userId: string, key: string, score: number): Promise<void> {
  await db.insert(users).values({ id: userId, displayName: "Learner" }).onConflictDoNothing();
  const [s] = await db.select().from(skillScores).where(and(eq(skillScores.userId, userId), eq(skillScores.skill, key)));
  const mastery = updateMastery(s?.mastery ?? 0, s?.attemptsCount ?? 0, score);
  const attemptsCount = (s?.attemptsCount ?? 0) + 1;
  const now = new Date();
  await db
    .insert(skillScores)
    .values({ userId, skill: key, mastery, attemptsCount, updatedAt: now })
    .onConflictDoUpdate({ target: [skillScores.userId, skillScores.skill], set: { mastery, attemptsCount, updatedAt: now } });
}
