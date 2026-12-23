"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { joinClass, startHomework, submitAssignment, type JoinResult } from "@/db/classes";
import type { AttemptResult } from "@/db/practice";
import { requireStudentId } from "@/lib/auth/session";

export async function joinClassAction(_prev: JoinResult | null, form: FormData): Promise<JoinResult> {
  const code = z.string().max(20).parse(form.get("code") ?? "");
  const result = await joinClass(getDb(), await requireStudentId(), code);
  if (result.ok) revalidatePath("/classes");
  return result;
}

const NumberKey = z.coerce.number().int().min(1).max(200);
const keyed = <T>(record: Record<string, T>) =>
  Object.fromEntries(Object.entries(record).map(([k, v]) => [NumberKey.parse(k), v])) as Record<number, T>;

const SubmitSchema = z.object({
  assignmentId: z.number().int().positive(),
  responses: z.record(z.string(), z.union([z.string().max(200), z.array(z.string().max(10)).max(5)])),
  confidence: z.record(z.string(), z.union([z.literal(1), z.literal(2), z.literal(3)])),
  timeMs: z.record(z.string(), z.number().min(0).max(4 * 60 * 60 * 1000)),
});

/** Grades a class reading on the server (answers reach the browser only in this result). */
export async function submitAssignmentAction(input: unknown): Promise<AttemptResult> {
  const p = SubmitSchema.parse(input);
  return submitAssignment(getDb(), await requireStudentId(), p.assignmentId, {
    responses: keyed(p.responses),
    confidence: keyed(p.confidence),
    timeMs: keyed(p.timeMs),
  });
}

/** Starts the student's own timer for a homework (feature 31), then opens the reading. */
export async function startHomeworkAction(form: FormData): Promise<void> {
  const id = z.coerce.number().int().positive().parse(form.get("assignmentId"));
  await startHomework(getDb(), await requireStudentId(), id);
  redirect(`/classes/reading/${id}`);
}
