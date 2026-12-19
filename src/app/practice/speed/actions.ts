"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { checkScan, checkSkim, readingMaterial, recordReading, scanRound, skimRound, type ReadingMaterial, type ReadingResult, type ScanPublic, type SkimPublic } from "@/db/speed";
import { requireStudentId } from "@/lib/auth/session";

// Server Functions are reachable by direct POST: validate everything. No revalidatePath (keeps the drill open).
const Slug = z.string().regex(/^[a-z0-9-]+$/);
const Seed = z.number().int().min(0).max(2 ** 31);
const Ms = z.number().min(0).max(60 * 60 * 1000);
const ResponseSchema = z.union([z.string().max(200), z.array(z.string().max(10)).max(5)]);

export async function newReadingAction(): Promise<ReadingMaterial | null> {
  return readingMaterial(getDb(), (await requireStudentId()));
}

export async function submitReadingAction(input: unknown): Promise<ReadingResult> {
  const p = z
    .object({
      slug: Slug,
      seed: Seed,
      kind: z.enum(["wpm", "repeated"]),
      roundsMs: z.array(z.number().min(1000).max(60 * 60 * 1000)).min(1).max(3),
      responses: z.record(z.string(), ResponseSchema),
    })
    .parse(input);
  const responses = Object.fromEntries(Object.entries(p.responses).map(([k, v]) => [z.coerce.number().int().min(1).max(200).parse(k), v]));
  return recordReading(getDb(), (await requireStudentId()), { ...p, responses });
}

export async function newSkimRoundAction(): Promise<SkimPublic[]> {
  return skimRound(getDb(), (await requireStudentId()));
}

export async function checkSkimAction(input: unknown) {
  const p = z.object({ questionId: z.number().int().positive(), seed: Seed, choice: z.number().int().min(-1).max(10), ms: Ms }).parse(input);
  return checkSkim(getDb(), (await requireStudentId()), p);
}

export async function newScanRoundAction(): Promise<ScanPublic[]> {
  return scanRound(getDb(), (await requireStudentId()));
}

export async function checkScanAction(input: unknown) {
  const p = z.object({ questionId: z.number().int().positive(), paragraph: z.string().regex(/^[A-Z]$/), ms: Ms }).parse(input);
  return checkScan(getDb(), (await requireStudentId()), p);
}
