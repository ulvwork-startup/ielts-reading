import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { QuestionGroupView } from "@/components/questions/question-group";
import { getDb } from "@/db/client";
import { getPassageBySlug } from "@/db/content";

export default function PassagePage(props: PageProps<"/passages/[slug]">) {
  return (
    <Suspense fallback={<PassageSkeleton />}>
      <PassageView params={props.params} />
    </Suspense>
  );
}

async function PassageView({ params }: { params: PageProps<"/passages/[slug]">["params"] }) {
  const { slug } = await params;
  const passage = await getPassageBySlug(getDb(), slug);
  if (!passage) notFound();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link href="/passages" className="text-sm text-muted hover:text-accent">
        ← All passages
      </Link>

      <div className="mt-4 grid gap-8 lg:grid-cols-2">
        {/* Passage */}
        <article className="rounded-xl border border-line bg-surface p-6 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-accent-soft px-2.5 py-1 font-medium text-accent-strong">
              Band {passage.difficulty.toFixed(1)}
            </span>
            <span className="text-muted">
              {passage.topic} · {passage.wordCount} words
            </span>
          </div>
          <h1 className="font-reading text-3xl font-semibold leading-tight text-ink">{passage.title}</h1>
          <div className="prose-reading mt-6 space-y-5 text-ink">
            {passage.paragraphs.map((p) => (
              <p key={p.label} className="flex gap-4">
                <span className="mt-1 font-sans text-sm font-bold text-accent">{p.label}</span>
                <span>{p.text}</span>
              </p>
            ))}
          </div>
        </article>

        {/* Questions */}
        <div className="space-y-5">
          {passage.questionGroups.map((g) => (
            <QuestionGroupView key={g.items[0].number} group={g} />
          ))}
          <p className="rounded-lg border border-dashed border-line p-4 text-center text-sm text-muted">
            Answering and feedback arrive in the next phase.
          </p>
        </div>
      </div>
    </div>
  );
}

function PassageSkeleton() {
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-2" aria-busy>
      <div className="h-[70vh] animate-pulse rounded-xl border border-line bg-surface-2" />
      <div className="h-[70vh] animate-pulse rounded-xl border border-line bg-surface-2" />
    </div>
  );
}
