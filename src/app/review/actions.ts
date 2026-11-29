"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { setPassageStatus } from "@/db/content";

// Local single-user app for now. When authentication arrives, this must check for an admin/editor role.
const ReviewSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  status: z.enum(["approved", "rejected", "needs_review"]),
});

export async function setReviewStatusAction(formData: FormData): Promise<void> {
  const { slug, status } = ReviewSchema.parse({ slug: formData.get("slug"), status: formData.get("status") });
  await setPassageStatus(getDb(), slug, status);
  revalidatePath("/review");
  revalidatePath("/passages");
}
