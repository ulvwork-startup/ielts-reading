"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import {
  checkPracticeItem,
  checkReviewItem,
  continueSession,
  finishReviewCards,
  NeedsPlacementError,
  sessionView,
  startSession,
  submitTimed,
  type CoachChecked,
  type SessionView,
} from "@/db/coach";
import { type AttemptResult } from "@/db/practice";
import { requireStudentId } from "@/lib/auth/session";

// Server Functions are reachable by direct POST: validate everything.
// They never call revalidatePath: the session screen updates from the returned view.
const Id = z.number().int().positive();
const Slug = z.string().regex(/^[a-z0-9-]+$/);
const Num = z.number().int().min(1).max(200);
const ResponseSchema = z.union([z.string().max(200), z.array(z.string().max(10)).max(5)]);
const Confidence = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const keyed = <T>(r: Record<string, T>) =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [Num.parse(Number(k)), v])) as Record<number, T>;

const view = async (row: Parameters<typeof sessionView>[2]) => sessionView(getDb(), (await requireStudentId()), row);

/** Home page and /today: start (or resume) today's session, or go to the placement test first. */
export async function startTodayAction(): Promise<void> {
  try {
    await startSession(getDb(), (await requireStudentId()));
  } catch (e) {
    if (e instanceof NeedsPlacementError) redirect("/placement");
    throw e;
  }
  redirect("/today");
}

export async function continueAction(input: unknown): Promise<SessionView> {
  const p = z.object({ id: Id, from: z.enum(["diagnose", "teach", "review"]) }).parse(input);
  return view(await continueSession(getDb(), (await requireStudentId()), p.id, p.from));
}

export async function checkPracticeAction(input: unknown): Promise<{ result: CoachChecked; view: SessionView }> {
  const p = z
    .object({ id: Id, number: Num, response: ResponseSchema, confidence: Confidence.optional(), justification: z.string().max(2000).optional() })
    .parse(input);
  const { row, result } = await checkPracticeItem(getDb(), (await requireStudentId()), p.id, p);
  return { result, view: await view(row) };
}

export async function submitTimedAction(input: unknown): Promise<{ result: AttemptResult; view: SessionView }> {
  const p = z
    .object({
      id: Id,
      responses: z.record(z.string(), ResponseSchema),
      confidence: z.record(z.string(), Confidence),
      timeMs: z.record(z.string(), z.number().min(0).max(4 * 60 * 60 * 1000)),
    })
    .parse(input);
  const { row, result } = await submitTimed(getDb(), (await requireStudentId()), p.id, {
    responses: keyed(p.responses),
    confidence: keyed(p.confidence),
    timeMs: keyed(p.timeMs),
  });
  return { result, view: await view(row) };
}

export async function checkReviewAction(input: unknown): Promise<{ result: CoachChecked; view: SessionView }> {
  const p = z.object({ id: Id, slug: Slug, number: Num, response: ResponseSchema, justification: z.string().max(2000).optional() }).parse(input);
  const { row, result } = await checkReviewItem(getDb(), (await requireStudentId()), p.id, p);
  return { result, view: await view(row) };
}

export async function finishCardsAction(input: unknown): Promise<SessionView> {
  const { id } = z.object({ id: Id }).parse(input);
  return view(await finishReviewCards(getDb(), (await requireStudentId()), id));
}
