"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { checkDrill, paraphraseRound, type DrillCheck, type RoundDrill } from "@/db/paraphrase";
import { requireStudentId } from "@/lib/auth/session";

// Validated: Server Functions are reachable by direct POST. No revalidatePath (keeps the round open).

export async function newRoundAction(): Promise<RoundDrill[]> {
  return paraphraseRound(getDb(), (await requireStudentId()));
}

export async function checkDrillAction(input: unknown): Promise<DrillCheck> {
  const p = z
    .object({ questionId: z.number().int().positive(), seed: z.number().int().min(0).max(2 ** 31), choice: z.number().int().min(0).max(10) })
    .parse(input);
  return checkDrill(getDb(), (await requireStudentId()), p);
}
