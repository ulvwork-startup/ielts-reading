"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { saveMock, startMock, submitMock } from "@/db/mock";
import { requireStudentId } from "@/lib/auth/session";

// Server Functions are reachable by direct POST: validate everything.
// No revalidatePath: the exam page keeps its own state; the result page loads fresh after submitting.
const Id = z.number().int().positive();
const Responses = z.record(z.string().regex(/^\d{1,2}$/), z.union([z.string().max(200), z.array(z.string().max(10)).max(5)]));
const Timing = z.object({
  perQuestionMs: z.record(z.string().regex(/^\d{1,2}$/), z.number().min(0).max(2 * 60 * 60 * 1000)),
  perPassageMs: z.record(z.string().regex(/^[a-z0-9-]+$/), z.number().min(0).max(2 * 60 * 60 * 1000)),
});

export async function startMockAction(): Promise<{ id: number }> {
  const row = await startMock(getDb(), (await requireStudentId()));
  return { id: row.id };
}

export async function saveMockAction(input: unknown): Promise<{ savedAt: number }> {
  const p = z.object({ id: Id, responses: Responses, timing: Timing.optional() }).parse(input);
  return saveMock(getDb(), (await requireStudentId()), p);
}

export async function submitMockAction(input: unknown): Promise<{ id: number }> {
  const p = z.object({ id: Id, responses: Responses, timing: Timing, auto: z.boolean() }).parse(input);
  const row = await submitMock(getDb(), (await requireStudentId()), p);
  return { id: row.id };
}
