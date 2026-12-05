import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { StartMockButton } from "@/components/mock/start-mock-button";
import { getDb } from "@/db/client";
import { activeMock, listMocks } from "@/db/mock";
import { requireUserId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Mock test" };

export default function MockPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">Full mock test</h1>
      <p className="mt-1 text-muted">The real Academic Reading format: 60 minutes, 3 passages, 40 questions.</p>
      <Suspense fallback={<div className="mt-8 h-64 animate-pulse rounded-xl bg-surface-2" />}>
        <MockHome />
      </Suspense>
    </div>
  );
}

async function MockHome() {
  await connection();
  const db = getDb();
  const [active, history] = await Promise.all([activeMock(db, (await requireUserId())), listMocks(db, (await requireUserId()))]);
  return (
    <div className="mt-8 space-y-6">
      {active ? (
        <section className="rounded-xl border border-accent/40 bg-surface p-6" data-testid="mock-resume">
          <p className="font-semibold text-ink">You have a test in progress.</p>
          <p className="mt-1 text-sm text-muted">The clock keeps running while you are away. Ends at {active.deadlineAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.</p>
          <Link href={`/mock/${active.id}`} className="mt-4 inline-flex rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong">
            Continue the test
          </Link>
        </section>
      ) : (
        <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8" data-testid="mock-intro">
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
            <li>60 minutes for everything. There is no extra time to transfer answers.</li>
            <li>3 passages getting harder, 40 questions numbered 1–40. Aim for about 20 minutes per passage.</li>
            <li>Highlight and take notes in the text. Use the numbers at the top to jump to any question.</li>
            <li>Answers save automatically. If you reload or lose the connection, the test continues with the same end time.</li>
            <li>At 00:00 your answers are submitted. You get a score out of 40 and an estimated band.</li>
          </ul>
          <div className="mt-5">
            <StartMockButton />
          </div>
        </section>
      )}

      {history.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold text-ink">Past mock tests</h2>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface text-sm" data-testid="mock-history">
            {history.map((m) => (
              <li key={m.id}>
                <Link href={`/mock/${m.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-surface-2">
                  <span className="text-ink">{m.startedAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
                  <span className="tabular-nums text-ink">
                    {m.score}/40 · est. band {m.band?.toFixed(1)}
                    {m.autoSubmitted && <span className="ml-2 text-xs text-muted">(time ran out)</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
