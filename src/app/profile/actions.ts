"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { MAX_BIO, MAX_IMAGE_CHARS, MAX_NAME, MAX_SCHOOL, ProfileError, updateProfile } from "@/db/profiles";
import { requireUserId } from "@/lib/auth/session";

const Input = z.object({
  name: z.string().max(MAX_NAME * 2),
  bio: z.string().max(MAX_BIO * 2),
  school: z.string().max(MAX_SCHOOL * 2),
  /** A data URL, null to remove the photo, or undefined to keep it. */
  image: z.string().max(MAX_IMAGE_CHARS).nullable().optional(),
});

/** Saves the signed-in user's own profile (never anyone else's: the id comes from the session). */
export async function saveProfileAction(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await requireUserId();
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That did not look right. Check the form and try again." };
  try {
    await updateProfile(getDb(), userId, parsed.data);
    return { ok: true };
  } catch (err) {
    if (err instanceof ProfileError) return { ok: false, error: err.message };
    throw err;
  }
}
