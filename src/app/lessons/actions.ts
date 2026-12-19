"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { getPassageBySlug } from "@/db/content";
import { applyLessonEvent, lessonHint, type Hint } from "@/db/lessons";
import { recordAttempt, type AttemptResult, type GradedItem } from "@/db/practice";
import { QUESTION_TYPES, type QuestionType } from "@/lib/content/schema";
import type { LessonProgress } from "@/lib/lessons/progress";
import { judgementFeedback, missingJustifications } from "@/lib/lessons/not-given";
import { requireStudentId } from "@/lib/auth/session";

// Server Functions are reachable by direct POST: validate everything.
const TypeSchema = z.enum(QUESTION_TYPES as [QuestionType, ...QuestionType[]]);
const Slug = z.string().regex(/^[a-z0-9-]+$/);
const Num = z.number().int().min(1).max(200);
const ResponseSchema = z.union([z.string().max(200), z.array(z.string().max(10)).max(5)]);
const Confidence = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const keyed = <T>(r: Record<string, T>) =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [Num.parse(Number(k)), v])) as Record<number, T>;

/** Finds the group containing the given numbers and checks it is of the expected type. */
async function groupTypeFor(slug: string, numbers: number[]): Promise<QuestionType> {
  const p = await getPassageBySlug(getDb(), slug);
  const group = p?.questionGroups.find((g) => numbers.every((n) => g.items.some((i) => i.number === n)));
  if (!group) throw new Error("Questions not found in one group");
  return group.type;
}

export type CheckedItem = GradedItem & { judgementFeedback: string | null };

const withJudgement = (type: QuestionType, r: GradedItem): CheckedItem => ({
  ...r,
  judgementFeedback:
    type === "true_false_not_given" || type === "yes_no_not_given"
      ? judgementFeedback(type, typeof r.response === "string" ? r.response : null, r.correctAnswer.replace(" ", "_"))
      : null,
});

export async function completeExampleAction(type: unknown): Promise<LessonProgress> {
  const t = TypeSchema.parse(type);
  const p = await applyLessonEvent(getDb(), (await requireStudentId()), t, { kind: "example_done" });
  return p;
}

export async function hintAction(input: unknown): Promise<Hint> {
  const { slug, number, level } = z.object({ slug: Slug, number: Num, level: z.union([z.literal(1), z.literal(2)]) }).parse(input);
  return lessonHint(getDb(), slug, number, level);
}

/** Guided practice: check one item at a time (answers are revealed only for that item). */
export async function checkItemAction(input: unknown): Promise<{ attemptId: number; result: CheckedItem }> {
  const p = z
    .object({
      slug: Slug,
      number: Num,
      response: ResponseSchema,
      confidence: Confidence.optional(),
      justification: z.string().max(2000).optional(),
      attemptId: z.number().int().positive().optional(),
      startedAt: z.number().int().positive(),
    })
    .parse(input);
  const type = await groupTypeFor(p.slug, [p.number]);
  if (missingJustifications(type, { [p.number]: p.response }, { [p.number]: p.justification }, [p.number]).length)
    throw new Error("Explain why the answer is NOT GIVEN before checking.");

  const res = await recordAttempt(
    getDb(),
    (await requireStudentId()),
    {
      slug: p.slug,
      responses: { [p.number]: p.response },
      confidence: p.confidence ? { [p.number]: p.confidence } : {},
      timeMs: {},
      startedAt: p.startedAt,
    },
    { mode: "lesson", numbers: [p.number], attemptId: p.attemptId, justifications: p.justification ? { [p.number]: p.justification } : {} },
  );
  return { attemptId: res.attemptId, result: withJudgement(type, res.items[0]) };
}

export async function completeGuidedAction(type: unknown): Promise<LessonProgress> {
  const t = TypeSchema.parse(type);
  const p = await applyLessonEvent(getDb(), (await requireStudentId()), t, { kind: "guided_done" });
  return p;
}

/**
 * Submit a whole question group: independent lesson practice (updates lesson progress)
 * or one round of mixed practice.
 */
export async function submitGroupAction(
  input: unknown,
): Promise<Omit<AttemptResult, "items"> & { items: CheckedItem[]; progress: LessonProgress | null }> {
  const p = z
    .object({
      mode: z.enum(["lesson", "mixed"]),
      lessonType: TypeSchema.optional(),
      slug: Slug,
      numbers: z.array(Num).min(1).max(20),
      responses: z.record(z.string(), ResponseSchema),
      confidence: z.record(z.string(), Confidence),
      justifications: z.record(z.string(), z.string().max(2000)),
      timeMs: z.record(z.string(), z.number().min(0).max(4 * 60 * 60 * 1000)),
      startedAt: z.number().int().positive(),
    })
    .parse(input);
  const type = await groupTypeFor(p.slug, p.numbers);
  if (p.mode === "lesson" && p.lessonType !== type) throw new Error("Group does not match the lesson");
  const responses = keyed(p.responses);
  const justifications = keyed(p.justifications);
  if (p.mode === "lesson" && missingJustifications(type, responses, justifications, p.numbers).length)
    throw new Error("Explain every NOT GIVEN answer before submitting.");

  const res = await recordAttempt(
    getDb(),
    (await requireStudentId()),
    { slug: p.slug, responses, confidence: keyed(p.confidence), timeMs: keyed(p.timeMs), startedAt: p.startedAt },
    { mode: p.mode === "lesson" ? "lesson" : "practice", numbers: p.numbers, justifications },
  );

  let progress: LessonProgress | null = null;
  if (p.mode === "lesson") {
    progress = await applyLessonEvent(getDb(), (await requireStudentId()), type, {
      kind: "independent_result",
      score: res.score / Math.max(1, res.maxScore),
    });
  }
  return { ...res, items: res.items.map((r) => withJudgement(type, r)), progress };
}
