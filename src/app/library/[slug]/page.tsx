import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PassageReader } from "@/components/practice/passage-reader";
import { getDb } from "@/db/client";
import { getPassageBySlug } from "@/db/content";
import { requireStudent } from "@/lib/auth/session";

/** Reading view for the library: the text only (tap a word for its meaning), no questions. */
export default function LibraryReadPage(props: PageProps<"/library/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto mt-8 h-[70vh] max-w-3xl animate-pulse rounded-xl bg-surface-2" />}>
      <ReadView params={props.params} />
    </Suspense>
  );
}

async function ReadView({ params }: { params: PageProps<"/library/[slug]">["params"] }) {
  await connection();
  await requireStudent();
  const { slug } = await params;
  const p = await getPassageBySlug(getDb(), slug);
  if (!p) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8" data-testid="library-reader">
      <Link href="/library" className="text-sm text-muted hover:text-accent">
        ← Library
      </Link>
      {/* Only the text is sent: no questions, answers or evidence. */}
      <PassageReader
        slug={p.slug}
        title={p.title}
        paragraphs={p.paragraphs}
        activeEvidence={null}
        meta={
          <>
            <span className="rounded-full bg-accent-soft px-2.5 py-1 font-medium text-accent-strong">Band {p.difficulty.toFixed(1)}</span>
            <span className="text-muted">
              {p.topic} · {p.wordCount} words
            </span>
          </>
        }
      />
      <p className="text-sm text-muted">
        Enjoyed it? Tap words you want to keep, then{" "}
        <Link href={`/passages/${p.slug}`} className="text-accent hover:underline">
          try the questions on this text
        </Link>
        .
      </p>
    </div>
  );
}
