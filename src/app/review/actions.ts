"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { setPassageStatus } from "@/db/content";
import { requireReviewer } from "@/lib/auth/session";

const ReviewSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  status: z.enum(["approved", "rejected", "needs_review"]),
});

export async function setReviewStatusAction(formData: FormData): Promise<void> {
  // Reviewers only (REVIEW_EMAILS): re-checked here, the page check does not protect the action.
  await requireReviewer();
  const { slug, status } = ReviewSchema.parse({ slug: formData.get("slug"), status: formData.get("status") });
  await setPassageStatus(getDb(), slug, status);
  revalidatePath("/review");
  revalidatePath("/passages");
}
