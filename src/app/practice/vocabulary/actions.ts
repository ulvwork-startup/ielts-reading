"use server";

import { z } from "zod";
import { requireStudentId } from "@/lib/auth/session";
import { vocabBank } from "@/lib/useofenglish/bank";
import { buildTest, newSeed, gradeTest, toPublicTest, type PublicTest, type TestResult } from "@/lib/useofenglish/test";

// Validated: Server Functions are reachable by direct POST. No revalidatePath (keeps the test screen open).

export async function newVocabTestAction(): Promise<PublicTest> {
  await requireStudentId();
  return toPublicTest(buildTest(vocabBank(), newSeed()));
}

export async function submitVocabTestAction(input: unknown): Promise<TestResult> {
  const p = z
    .object({
      seed: z.number().int().min(0).max(2 ** 31),
      answers: z.record(z.string().max(16), z.string().max(60)),
    })
    .parse(input);
  await requireStudentId();
  // Not stored yet (v1): skill_scores keys are read as question types elsewhere, so results need their own table.
  return gradeTest(vocabBank(), p.seed, p.answers);
}
