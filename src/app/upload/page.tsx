import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { UploadForm } from "@/components/upload/upload-form";
import { getDb } from "@/db/client";
import { listUploads, uploadUsage } from "@/db/uploads";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "My material" };

export default function UploadPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="display text-4xl sm:text-5xl text-ink">My material</h1>
      <p className="mt-2 text-muted">
        Use a passage from your own book or handout: take a photo or upload a PDF, check the text, then add the
        book&apos;s questions or let the app write some. Students practise it with evidence feedback, tap-a-word and
        the tutor; teachers start it as a class reading.
      </p>
      <Suspense fallback={<div className="mt-8 h-60 animate-pulse rounded-xl bg-surface-2" />}>
        <Uploads />
      </Suspense>
    </div>
  );
}

const STATUS_LABEL = { review: "Check the text", questions: "Add questions", published: "Ready" } as const;
const FILE_STATUS_LABEL = { review: "Add the answer key", questions: "Add the answer key", published: "Ready" } as const;

async function Uploads() {
  await connection();
  const user = await requireUser();
  const userId = user.id;
  const teacher = user.role === "teacher";
  const db = getDb();
  const [items, usage] = await Promise.all([listUploads(db, userId), uploadUsage(db, userId)]);
  return (
    <>
      <section className="mt-8 rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-label="Upload a passage">
        <UploadForm remaining={usage.remaining} limit={usage.limit} teacher={teacher} />
      </section>
      <section className="mt-10">
        <h2 className="text-lg font-semibold text-ink">Your passages</h2>
        {items.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nothing uploaded yet. Your passages stay private: only you (and a class you assign one to) can open them.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line border-t-2 border-ink" data-testid="upload-list">
            {items.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{u.title || "Untitled passage"}</p>
                  <p className="text-xs text-muted">
                    {(u.questionsMode === "file" ? FILE_STATUS_LABEL : STATUS_LABEL)[u.status]} ·{" "}
                    {u.questionsMode === "file" ? "file with your answer key" : u.questionsMode === "own" ? "book questions" : "generated questions (not verified)"} ·{" "}
                    {u.createdAt.toLocaleDateString("en-GB")}
                  </p>
                </div>
                <div className="flex gap-3 text-sm">
                  {u.slug && teacher && (
                    <Link href="/teach" className="font-medium text-ink underline decoration-highlight decoration-4 underline-offset-4">
                      Use in a class
                    </Link>
                  )}
                  {u.slug && !teacher && (
                    <Link href={`/passages/${u.slug}`} className="font-medium text-ink underline decoration-highlight decoration-4 underline-offset-4">
                      Practise
                    </Link>
                  )}
                  <Link href={`/upload/${u.id}`} className="text-muted hover:text-ink">
                    {u.status === "published" ? "Details" : "Continue"}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
