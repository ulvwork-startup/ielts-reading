import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ParaphraseHunter } from "@/components/vocab/paraphrase-hunter";
import { getDb } from "@/db/client";
import { paraphraseRound } from "@/db/paraphrase";
import { requireUserId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Paraphrase hunter" };

export default function ParaphrasePage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">Paraphrase hunter</h1>
      <p className="mt-1 text-muted">
        IELTS questions rarely use the words of the text. Find the sentence that says the same thing in other words.
      </p>
      <div className="mt-8">
        <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-surface-2" />}>
          <Round />
        </Suspense>
      </div>
    </div>
  );
}

async function Round() {
  await connection();
  return <ParaphraseHunter initial={await paraphraseRound(getDb(), (await requireUserId()))} />;
}
