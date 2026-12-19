"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { savePlan } from "@/db/dashboard";
import { DAILY_MINUTES, type DailyMinutes } from "@/lib/plan/plan";
import { requireStudentId } from "@/lib/auth/session";

// Validated: Server Functions are reachable by direct POST.
const Schema = z.object({
  targetBand: z.coerce.number().min(4).max(9).multipleOf(0.5),
  examDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .or(z.literal(""))
    .transform((v) => v || null),
  dailyMinutes: z.coerce.number().refine((v): v is DailyMinutes => (DAILY_MINUTES as readonly number[]).includes(v)),
});

export async function savePlanAction(_prev: { error: string | null }, form: FormData): Promise<{ error: string | null }> {
  const p = Schema.safeParse({ targetBand: form.get("targetBand"), examDate: form.get("examDate") ?? "", dailyMinutes: form.get("dailyMinutes") });
  if (!p.success) return { error: "Check the target band, exam date and daily minutes." };
  if (p.data.examDate && new Date(`${p.data.examDate}T23:59:59`) < new Date()) return { error: "The exam date is in the past." };
  await savePlan(getDb(), (await requireStudentId()), { targetBand: p.data.targetBand, examDate: p.data.examDate, dailyMinutes: p.data.dailyMinutes as DailyMinutes });
  return { error: null };
}
