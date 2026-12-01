"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { LOCAL_USER_ID } from "@/db/practice";
import { askTutor, tutorHistory, tutorUsage, TutorLimitError, type TutorTurn } from "@/db/tutor";
import { MAX_QUESTION_CHARS } from "@/lib/tutor/tutor";

// Server Functions are reachable by direct POST: validate everything. No revalidatePath (keeps the page state).
const Ref = z.object({ slug: z.string().regex(/^[a-z0-9-]+$/), number: z.number().int().min(1).max(200) });

export async function tutorHistoryAction(input: unknown): Promise<{ turns: TutorTurn[]; remaining: number }> {
  const p = Ref.parse(input);
  const db = getDb();
  return { turns: await tutorHistory(db, LOCAL_USER_ID, p.slug, p.number), remaining: (await tutorUsage(db, LOCAL_USER_ID)).remaining };
}

export async function askTutorAction(
  input: unknown,
): Promise<{ ok: true; reply: string; blocked: boolean; remaining: number } | { ok: false; error: string }> {
  const p = Ref.extend({ question: z.string().min(1).max(MAX_QUESTION_CHARS) }).parse(input);
  try {
    const r = await askTutor(getDb(), LOCAL_USER_ID, p);
    return { ok: true, reply: r.reply, blocked: r.blocked, remaining: r.remaining };
  } catch (e) {
    if (e instanceof TutorLimitError) return { ok: false, error: "You have used today's tutor messages. Try again tomorrow." };
    console.error("Tutor failed:", e instanceof Error ? e.message : e);
    return { ok: false, error: "The tutor is not available right now. Try again in a moment." };
  }
}
