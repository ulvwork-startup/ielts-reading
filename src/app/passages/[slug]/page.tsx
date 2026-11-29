import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PracticeSession } from "@/components/practice/practice-session";
import { getDb } from "@/db/client";
import { getPassageBySlug } from "@/db/content";
import { toPublicPassage } from "@/lib/practice/public";

export default function PassagePage(props: PageProps<"/passages/[slug]">) {
  return (
    <Suspense fallback={<PassageSkeleton />}>
      <PassageView params={props.params} />
    </Suspense>
  );
}

async function PassageView({ params }: { params: PageProps<"/passages/[slug]">["params"] }) {
  await connection();
  const { slug } = await params;
  const passage = await getPassageBySlug(getDb(), slug);
  if (!passage) notFound();

  // Only the public view (no answers, no evidence) is sent to the browser.
  return <PracticeSession passage={toPublicPassage(passage)} />;
}

function PassageSkeleton() {
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-2" aria-busy>
      <div className="h-[70vh] animate-pulse rounded-xl border border-line bg-surface-2" />
      <div className="h-[70vh] animate-pulse rounded-xl border border-line bg-surface-2" />
    </div>
  );
}
