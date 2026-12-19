import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PassageBrowser } from "@/components/teach/passage-browser";
import { inBank } from "@/db/bank";
import { getDb } from "@/db/client";
import { listPassages } from "@/db/content";
import { passages as passageRows } from "@/db/schema";
import { requireTeacher } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Passages (teacher)" };

/** Feature 34: the shared bank for teachers. Open a passage to read it whole, with its questions and answer key. */
export default function TeachPassagesPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="display text-4xl sm:text-5xl text-ink">Passages</h1>
      <p className="mt-2 text-muted">
        Every passage in the app. Open one to read the whole text with its questions and answer key, then use it in a
        class or as homework.
      </p>
      <Suspense fallback={<div className="mt-8 h-80 animate-pulse rounded-xl bg-surface-2" />}>
        <List />
      </Suspense>
    </div>
  );
}

async function List() {
  await connection();
  await requireTeacher();
  const db = getDb();
  const [summaries, texts] = await Promise.all([
    listPassages(db),
    db.select({ slug: passageRows.slug, paragraphs: passageRows.paragraphs }).from(passageRows).where(inBank),
  ]);
  const first = new Map(texts.map((t) => [t.slug, t.paragraphs[0]?.text ?? ""]));
  return (
    <div className="mt-8">
      <PassageBrowser
        passages={summaries.map((p) => ({
          slug: p.slug,
          title: p.title,
          band: p.difficulty,
          topic: p.topic,
          words: p.wordCount,
          questions: p.questionCount,
          types: p.questionTypes,
          preview: (first.get(p.slug) ?? "").slice(0, 280),
        }))}
      />
    </div>
  );
}
