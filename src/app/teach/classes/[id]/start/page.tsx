import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { StartReadingForm } from "@/components/classroom/start-reading-form";
import { getDb } from "@/db/client";
import { DEFAULT_ASSIGNMENT_MINUTES, listTeacherClasses } from "@/db/classes";
import { inBank } from "@/db/bank";
import { listPassages } from "@/db/content";
import { passages as passageRows } from "@/db/schema";
import { ownUploadedPassages } from "@/db/uploads";
import { requireTeacher } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Start a reading" };

export default function StartPage(props: PageProps<"/teach/classes/[id]/start">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <Suspense fallback={<div className="h-80 animate-pulse rounded-xl bg-surface-2" />}>
        <Start params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Start({
  params,
  searchParams,
}: {
  params: PageProps<"/teach/classes/[id]/start">["params"];
  searchParams: PageProps<"/teach/classes/[id]/start">["searchParams"];
}) {
  await connection();
  const query = await searchParams;
  const homework = query.mode === "homework";
  const initialSlug = typeof query.slug === "string" ? query.slug : null;
  const teacher = await requireTeacher();
  const id = Number((await params).id);
  const db = getDb();
  // Only the teacher's own classes.
  const cls = (await listTeacherClasses(db, teacher.id)).find((c) => c.id === id);
  if (!cls) notFound();
  const [summaries, texts, own] = await Promise.all([
    listPassages(db),
    db.select({ slug: passageRows.slug, paragraphs: passageRows.paragraphs }).from(passageRows).where(inBank),
    // The teacher's own uploaded passages (feature 30): private, listed only for their owner.
    ownUploadedPassages(db, teacher.id),
  ]);
  const firstParagraph = new Map(texts.map((t) => [t.slug, t.paragraphs[0]?.text ?? ""]));
  const ownChoices = own.map((p) => ({ ...p, band: null, topic: "Own material" }));
  const bankChoices = summaries.map((p) => ({
      slug: p.slug,
      title: p.title,
      band: p.difficulty,
      topic: p.topic,
      words: p.wordCount,
      questions: p.questionCount,
      types: p.questionTypes,
      // Only the start of the text: the teacher's choice needs no answers.
      preview: (firstParagraph.get(p.slug) ?? "").slice(0, 280),
  }));
  // A passage chosen on the Passages page (feature 34) comes first, already selected.
  const passages = [...ownChoices, ...bankChoices].sort((a, b) => Number(b.slug === initialSlug) - Number(a.slug === initialSlug));
  return (
    <>
      <Link href={`/teach/classes/${cls.id}`} className="text-sm text-muted hover:text-accent">
        ← {cls.name}
      </Link>
      <h1 className="display mt-2 text-4xl sm:text-5xl text-ink">{homework ? "Set homework" : "Start a reading"}</h1>
      <p className="mt-1 text-sm text-muted">
        {cls.students} student{cls.students === 1 ? "" : "s"} in {cls.name}. Pick a passage and the time, in class now or as homework.
        {cls.openAssignmentId && " Starting a new reading in class ends the one that is running now (homework stays open)."}
      </p>
      <div className="mt-6">
        <StartReadingForm
          classId={cls.id}
          students={cls.students}
          code={cls.code}
          passages={passages}
          defaultMinutes={DEFAULT_ASSIGNMENT_MINUTES}
          initialMode={homework ? "homework" : "live"}
          initialSlug={initialSlug}
        />
      </div>
    </>
  );
}
