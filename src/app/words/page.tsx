import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ReviewSession } from "@/components/vocab/review-session";
import { getDb } from "@/db/client";
import { dueCards, dueCount, listDeck } from "@/db/vocab";
import { POS_LABELS } from "@/lib/vocab/dictionary-types";
import type { WordPos } from "@/lib/vocab/words";
import { requireStudentId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Words" };

export default function WordsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="display text-4xl sm:text-5xl text-ink">Words</h1>
      <p className="mt-1 text-muted">
        Words you saved while reading, brought back just before you would forget them. Always in the sentence you met them in.
      </p>
      <Suspense fallback={<div className="mt-8 h-64 animate-pulse rounded-xl bg-surface-2" />}>
        <WordsContent />
      </Suspense>
    </div>
  );
}

const SESSION_SIZE = 20;

async function WordsContent() {
  await connection();
  const db = getDb();
  const now = new Date();
  const [due, cards, deck] = await Promise.all([dueCount(db, (await requireStudentId()), now), dueCards(db, (await requireStudentId()), now, SESSION_SIZE), listDeck(db, (await requireStudentId()))]);
  const next = deck.find((d) => d.due > now);

  return (
    <div className="mt-8 space-y-8">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3 border-b-2 border-ink pb-6" data-testid="words-summary">
        <div>
          <p className="text-base font-medium text-ink">Due now</p>
          <p className="display mt-1 text-7xl tabular-nums text-ink sm:text-8xl" data-testid="due-count">
            <span className={due > 0 ? "marker-full draw" : ""}>{due}</span>
          </p>
        </div>
        <div className="pb-2 text-muted">
          <p>{deck.length} words in your deck.</p>
          {due === 0 && next && <p>Next review: {next.due.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}.</p>}
          {deck.length === 0 && (
            <p>
              Tap any word while reading a{" "}
              <Link href="/passages" className="text-accent hover:underline">
                passage
              </Link>{" "}
              to see its meaning and add it here.
            </p>
          )}
        </div>
      </div>

      {cards.length > 0 && <ReviewSession cards={cards} dueTotal={due} />}

      <Link
        href="/practice/paraphrase"
        className="group block border-y border-line py-5 hover:bg-accent-soft sm:px-2"
        data-testid="paraphrase-link"
      >
        <p className="text-lg font-semibold text-ink">
          <span className="underline decoration-marker-cyan decoration-[5px] underline-offset-4 group-hover:decoration-[9px]">Paraphrase hunter</span>
        </p>
        <p className="mt-1 text-sm text-muted">Match question wording to the sentence in the text that says it differently. 8 quick rounds.</p>
      </Link>

      {deck.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold text-ink">Your deck</h2>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface" data-testid="deck">
            {deck.map((d) => (
              <li key={d.id} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[10rem_1fr_7rem]">
                <span className="font-semibold text-ink">
                  {d.word}
                  {d.pos && <span className="ml-1 text-xs font-normal italic text-accent">{POS_LABELS[d.pos as WordPos]}</span>}
                </span>
                <span className="text-muted">{d.definition}</span>
                <span className="text-right text-xs tabular-nums text-muted">
                  {d.due <= now ? "due now" : `due ${d.due.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">
            Definitions from Open English WordNet (CC BY 4.0), based on Princeton WordNet. Scheduling by FSRS.
          </p>
        </section>
      )}
    </div>
  );
}
