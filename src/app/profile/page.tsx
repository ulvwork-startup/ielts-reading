import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ProfileForm } from "@/components/profile/profile-form";
import { getDb } from "@/db/client";
import { getProfile } from "@/db/profiles";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "My profile" };

/** Feature 36: the signed-in user's own profile (students and teachers alike). */
export default function MyProfilePage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="display text-4xl sm:text-5xl text-ink">My profile</h1>
      <Suspense fallback={<div className="mt-8 h-80 animate-pulse rounded-xl bg-surface-2" />}>
        <Own />
      </Suspense>
    </div>
  );
}

async function Own() {
  await connection();
  const user = await requireUser();
  const p = (await getProfile(getDb(), user.id, user.id))!;
  return (
    <>
      <p className="mt-2 text-muted">
        {p.role === "teacher"
          ? "Students in your classes see your name, photo, school and what you write here."
          : "Your teacher and classmates see your name, photo and what you write here. Your scores are never on your profile."}{" "}
        <Link href={`/profile/${p.id}`} className="font-medium text-accent hover:underline">
          See it as others do
        </Link>
      </p>
      <section className="mt-8 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <ProfileForm initial={{ name: p.name, bio: p.bio ?? "", school: p.school ?? "", image: p.image, role: p.role }} />
      </section>
      {p.role === "student" && (
        <section className="mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-label="Goal">
          <h2 className="font-semibold text-ink">Goal</h2>
          <p className="mt-1 text-sm text-muted">Only you and your teachers see this.</p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-muted">Target band</dt>
              <dd className="font-medium text-ink">{p.targetBand?.toFixed(1) ?? "Not set"}</dd>
            </div>
            <div>
              <dt className="text-muted">Exam date</dt>
              <dd className="font-medium text-ink">{p.examDate ? new Date(`${p.examDate}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Not set"}</dd>
            </div>
          </dl>
          <Link href="/plan" className="mt-3 inline-block text-sm font-medium text-accent hover:underline">
            Change them in your study plan
          </Link>
        </section>
      )}
    </>
  );
}
