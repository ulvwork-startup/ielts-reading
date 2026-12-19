"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { currentPlacementMaterial, startPlacement, submitPlacementStep, type StepOutcome } from "@/db/placement";
import { setLevel } from "@/db/progress";
import { LEVELS } from "@/lib/progress/levels";
import { requireStudentId } from "@/lib/auth/session";

// Server Functions are reachable by direct POST: validate everything.
// No revalidatePath here: it would re-render the page and swap the open question set.
const Num = z.number().int().min(1).max(200);
const ResponseSchema = z.union([z.string().max(200), z.array(z.string().max(10)).max(5)]);
const Confidence = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const keyed = <T>(r: Record<string, T>) =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [Num.parse(Number(k)), v])) as Record<number, T>;

export type PlacementStart = { testId: number; startedAt: number; step: number; material: NonNullable<Awaited<ReturnType<typeof currentPlacementMaterial>>> };

export async function startPlacementAction(): Promise<PlacementStart> {
  const db = getDb();
  const test = await startPlacement(db, (await requireStudentId()));
  const material = await currentPlacementMaterial(db, test);
  if (!material) throw new Error("Could not load the first question set");
  return { testId: test.id, startedAt: test.startedAt.getTime(), step: 1, material };
}

export async function submitPlacementStepAction(input: unknown): Promise<StepOutcome> {
  const p = z
    .object({
      testId: z.number().int().positive(),
      slug: z.string().regex(/^[a-z0-9-]+$/),
      groupIndex: z.number().int().min(0).max(20),
      responses: z.record(z.string(), ResponseSchema),
      confidence: z.record(z.string(), Confidence),
      timeMs: z.record(z.string(), z.number().min(0).max(4 * 60 * 60 * 1000)),
    })
    .parse(input);
  return submitPlacementStep(getDb(), (await requireStudentId()), {
    testId: p.testId,
    slug: p.slug,
    groupIndex: p.groupIndex,
    responses: keyed(p.responses),
    confidence: keyed(p.confidence),
    timeMs: keyed(p.timeMs),
  });
}

/** Skip the test and start the path at the first level. */
export async function startAtFirstLevelAction(): Promise<void> {
  await setLevel(getDb(), (await requireStudentId()), LEVELS[0]);
}
