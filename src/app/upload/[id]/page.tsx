import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AnswerKeyEditor } from "@/components/upload/answer-key-editor";
import { UploadEditor } from "@/components/upload/upload-editor";
import { KeyRowsSchema } from "@/lib/upload/answer-key";
import { getDb } from "@/db/client";
import { draftProblems, getUpload, uploadGroups, uploadUsage } from "@/db/uploads";
import { requireUser } from "@/lib/auth/session";
import { QUESTION_TYPE_LABELS, type QuestionGroup } from "@/lib/content/schema";
import { DraftQuestionsSchema } from "@/lib/upload/own-questions";

export const metadata: Metadata = { title: "Check your passage" };

export default function UploadDraftPage(props: PageProps<"/upload/[id]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href="/upload" className="text-sm text-muted hover:text-ink">
        ← My material
      </Link>
      <Suspense fallback={<div className="mt-6 h-[60vh] animate-pulse rounded-xl bg-surface-2" />}>
        <Draft params={props.params} />
      </Suspense>
    </div>
  );
}

async function Draft({ params }: { params: PageProps<"/upload/[id]">["params"] }) {
  await connection();
  const user = await requireUser();
  const userId = user.id;
  const id = Number((await params).id);
  const db = getDb();
  // Owner only: anyone else gets the not-found screen (same as a missing upload).
  const u = Number.isInteger(id) ? await getUpload(db, userId, id) : null;
  if (!u) notFound();
  const usage = await uploadUsage(db, userId);
  const groups = uploadGroups(u) as QuestionGroup[];
  // Generated questions are never shown before practice (their answer key would reach the browser):
  // only how many there are and of which types.
  const generated =
    u.questionsMode === "generated"
      ? {
          count: groups.reduce((n, g) => n + (g.items?.length ?? 0), 0),
          types: [...new Set(groups.map((g) => QUESTION_TYPE_LABELS[g.type] ?? g.type))],
        }
      : null;
  // File mode (feature 35): the file beside the answer key.
  if (u.questionsMode === "file")
    return (
      <AnswerKeyEditor
        upload={{ id: u.id, status: u.status, mimeType: u.mimeType, hasOriginal: u.hasOriginal, title: u.title, rows: KeyRowsSchema.catch([]).parse(u.questionGroups ?? []) }}
      />
    );
  return (
    <UploadEditor
      upload={{
        id: u.id,
        status: u.status,
        questionsMode: u.questionsMode === "own" ? "own" : "generated",
        mimeType: u.mimeType,
        hasOriginal: u.hasOriginal,
        title: u.title,
        paragraphs: u.paragraphs,
        passageSlug: u.passageSlug,
      }}
      ownQuestions={u.questionsMode === "own" ? DraftQuestionsSchema.catch([]).parse(u.questionGroups ?? []) : []}
      generated={generated}
      problems={u.status === "questions" ? draftProblems(u) : []}
      remaining={usage.remaining}
      teacher={user.role === "teacher"}
    />
  );
}
