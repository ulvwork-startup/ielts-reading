import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { VocabTest } from "@/components/useofenglish/vocab-test";
import { requireStudentId } from "@/lib/auth/session";
import { vocabBank } from "@/lib/useofenglish/bank";
import { buildTest, newSeed, toPublicTest } from "@/lib/useofenglish/test";

export const metadata: Metadata = { title: "Vocabulary test" };

export default function VocabularyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="display text-4xl sm:text-5xl text-ink">Vocabulary test</h1>
      <p className="mt-2 text-lg text-muted">
        The vocabulary section of a university English exam: 15 questions in three parts, B2 level and above. You have 15 minutes, as in the exam.
      </p>
      <div className="mt-8">
        <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-surface-2" />}>
          <Test />
        </Suspense>
      </div>
    </div>
  );
}

async function Test() {
  await connection();
  await requireStudentId();
  return <VocabTest initial={toPublicTest(buildTest(vocabBank(), newSeed()))} />;
}
