import { z } from "zod";
import { itemMarks, ParagraphSchema, QuestionGroupSchema } from "../content/schema";

/**
 * The loose contract for uploaded passages (feature 30, decision 2026-12-08): the uploader is responsible for the
 * content, so NOTHING here checks IELTS format rules (standards.ts), evidence quotes, word limits, text order, band
 * or answer correctness, and nothing is rewritten. It only keeps what the app needs to run: paragraphs to show,
 * question groups in a shape the screens and grading understand (each with a known type), and an answer for every
 * question. validatePassage / PassageSchema are never applied to an uploaded passage.
 */
export const UploadedPassageSchema = z.object({
  slug: z.string().regex(/^own-[a-z0-9]+$/),
  title: z.string().min(1).max(200),
  paragraphs: z.array(ParagraphSchema).min(1).max(26),
  questionGroups: z.array(QuestionGroupSchema).min(1, "Add at least one question"),
});

export type UploadedPassage = z.infer<typeof UploadedPassageSchema>;

/**
 * Structure the screens rely on (not content quality): unique paragraph labels, and question numbers that do not
 * collide (answers and feedback are keyed by number). Gaps or odd ordering are allowed.
 */
export function checkUploadedStructure(passage: UploadedPassage): string[] {
  const problems: string[] = [];
  const labels = passage.paragraphs.map((p) => p.label);
  if (new Set(labels).size !== labels.length) problems.push("Two paragraphs have the same letter.");
  const used = new Set<number>();
  for (const group of passage.questionGroups) {
    for (const item of group.items) {
      for (let n = item.number; n < item.number + itemMarks(item); n++) {
        if (used.has(n)) problems.push(`Question ${n} appears twice.`);
        used.add(n);
      }
    }
  }
  return problems;
}
