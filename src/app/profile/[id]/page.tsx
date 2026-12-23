import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Avatar } from "@/components/profile/avatar";
import { getDb } from "@/db/client";
import { getProfile } from "@/db/profiles";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Profile" };

/** Feature 36: someone's profile, for people who share a class with them (and for themselves). */
export default function ProfilePage(props: PageProps<"/profile/[id]">) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <Suspense fallback={<div className="h-60 animate-pulse rounded-xl bg-surface-2" />}>
        <View params={props.params} />
      </Suspense>
    </div>
  );
}

async function View({ params }: { params: PageProps<"/profile/[id]">["params"] }) {
  await connection();
  const viewer = await requireUser();
  const p = await getProfile(getDb(), viewer.id, (await params).id);
  if (!p) notFound();
  return (
    <article data-testid="profile">
      <div className="flex items-center gap-5">
        <Avatar name={p.name} image={p.image} size={88} />
        <div className="min-w-0">
          <h1 className="display truncate text-4xl text-ink">{p.name}</h1>
          <p className="mt-1 text-sm text-muted">
            {p.role === "teacher" ? "Teacher" : "Student"}
            {p.school && ` · ${p.school}`}
          </p>
        </div>
      </div>
      {p.bio ? (
        <p className="mt-6 whitespace-pre-line text-ink">{p.bio}</p>
      ) : (
        <p className="mt-6 text-sm text-muted">{p.self ? "You have not written anything about yourself yet." : "Nothing written yet."}</p>
      )}
      {(p.targetBand !== null || p.examDate !== null) && (
        <dl className="mt-6 grid grid-cols-2 gap-3 rounded-2xl border border-line bg-surface p-5 text-sm" aria-label="Goal">
          <div>
            <dt className="text-muted">Target band</dt>
            <dd className="font-medium text-ink">{p.targetBand?.toFixed(1) ?? "Not set"}</dd>
          </div>
          <div>
            <dt className="text-muted">Exam date</dt>
            <dd className="font-medium text-ink">{p.examDate ? new Date(`${p.examDate}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Not set"}</dd>
          </div>
        </dl>
      )}
      {p.sharedClasses.length > 0 && (
        <p className="mt-6 text-sm text-muted">
          {p.sharedClasses.length === 1 ? "Class" : "Classes"} you share: {p.sharedClasses.join(", ")}
        </p>
      )}
      {p.self && (
        <Link href="/profile" className="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-6 font-semibold text-highlight">
          Edit my profile
        </Link>
      )}
    </article>
  );
}
