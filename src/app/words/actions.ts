"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { addToDeck, gradeCard, lookupInPassage, revealCard, type AddResult, type ReviewAnswer, type WordLookup } from "@/db/vocab";
import { requireStudentId } from "@/lib/auth/session";

// Server Functions are reachable by direct POST: validate everything.
// No revalidatePath: the reader and the review session keep their own state.
const WordRef = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  paragraph: z.string().regex(/^[A-Z]$/),
  offset: z.number().int().min(0).max(20_000),
});
const CardId = z.number().int().positive();

export async function lookupWordAction(input: unknown): Promise<WordLookup | null> {
  return lookupInPassage(getDb(), (await requireStudentId()), WordRef.parse(input));
}

export async function addWordAction(input: unknown): Promise<AddResult> {
  return addToDeck(getDb(), (await requireStudentId()), WordRef.parse(input));
}

export async function revealCardAction(id: unknown): Promise<ReviewAnswer> {
  return revealCard(getDb(), (await requireStudentId()), CardId.parse(id));
}

export async function gradeCardAction(input: unknown): Promise<{ due: string; dueCount: number }> {
  const p = z.object({ id: CardId, grade: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]) }).parse(input);
  const r = await gradeCard(getDb(), (await requireStudentId()), p.id, p.grade);
  return { due: r.due.toISOString(), dueCount: r.dueCount };
}
