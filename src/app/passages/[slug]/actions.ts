"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { pendingAssignments } from "@/db/classes";
import { recordAttempt, saveReflection, type AttemptResult } from "@/db/practice";
import { ERROR_TYPES } from "@/lib/practice/errors";
import { requireStudentId } from "@/lib/auth/session";

// Server Functions are reachable by direct POST, so every input is validated here.
const NumberKey = z.coerce.number().int().min(1).max(200);

const SubmissionSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  responses: z.record(
    z.string(),
    z.union([z.string().max(200), z.array(z.string().max(10)).max(5)]),
  ),
  confidence: z.record(z.string(), z.union([z.literal(1), z.literal(2), z.literal(3)])),
  timeMs: z.record(z.string(), z.number().min(0).max(4 * 60 * 60 * 1000)),
  startedAt: z.number().int().positive(),
});

const keyed = <T>(record: Record<string, T>) =>
  Object.fromEntries(Object.entries(record).map(([k, v]) => [NumberKey.parse(k), v])) as Record<number, T>;

export async function submitAttemptAction(input: unknown): Promise<AttemptResult> {
  const parsed = SubmissionSchema.parse(input);
  const userId = await requireStudentId();
  // A passage in an open class reading is graded only there (otherwise its answers would leak to the class).
  if ((await pendingAssignments(getDb(), userId)).some((a) => a.slug === parsed.slug))
    throw new Error("This passage is in your class reading: submit it there.");
  return recordAttempt(getDb(), userId, {
    slug: parsed.slug,
    responses: keyed(parsed.responses),
    confidence: keyed(parsed.confidence),
    timeMs: keyed(parsed.timeMs),
    startedAt: parsed.startedAt,
  });
}

const ReflectionSchema = z.object({
  answerId: z.number().int().positive(),
  errorType: z.enum(ERROR_TYPES),
  explanation: z.string().max(2000),
});

export async function saveReflectionAction(input: unknown): Promise<{ ok: true }> {
  const parsed = ReflectionSchema.parse(input);
  await saveReflection(getDb(), (await requireStudentId()), parsed);
  return { ok: true };
}
