import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { Role } from "@/db/schema";
import { getAuth } from "./auth";

/**
 * Data access layer for the signed-in user (Next.js "Authentication" guide). Every page and Server Action
 * gets the user from here, never from the browser. Read once per request (React cache).
 */

export type CurrentUser = { id: string; name: string; email: string; role: Role; image: string | null };

export const currentUser = cache(async (): Promise<CurrentUser | null> => {
  const s = await getAuth().api.getSession({ headers: await headers() });
  if (!s) return null;
  const role = (s.user as { role?: string }).role === "teacher" ? "teacher" : "student";
  return { id: s.user.id, name: s.user.name, email: s.user.email, role, image: s.user.image ?? null };
});

/** The signed-in user; sends anyone else to the sign-in page. */
export async function requireUser(): Promise<CurrentUser> {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}

export async function requireUserId(): Promise<string> {
  return (await requireUser()).id;
}

/** Teacher pages and actions: students are sent home. */
export async function requireTeacher(): Promise<CurrentUser> {
  const u = await requireUser();
  if (u.role !== "teacher") redirect("/");
  return u;
}

/**
 * Learner pages and actions (placement, practice, progress, words, plan, classes as a member...): teachers are
 * sent to their classes. A teacher account never takes the placement test or builds learner history.
 */
export async function requireStudent(): Promise<CurrentUser> {
  const u = await requireUser();
  if (u.role === "teacher") redirect("/teach");
  return u;
}

export async function requireStudentId(): Promise<string> {
  return (await requireStudent()).id;
}

/**
 * Content reviewers: accounts whose email is listed in REVIEW_EMAILS (comma-separated). The review page shows
 * answer keys and can approve or reject passages, so nobody else may open it. Unset = closed to everyone.
 */
export function isReviewer(u: Pick<CurrentUser, "email"> | null): boolean {
  if (!u) return false;
  const allowed = (process.env.REVIEW_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(u.email.toLowerCase());
}

/** Review page and actions: anyone who is not a reviewer gets the not-found screen. */
export async function requireReviewer(): Promise<CurrentUser> {
  const u = await requireUser();
  if (!isReviewer(u)) notFound();
  return u;
}
