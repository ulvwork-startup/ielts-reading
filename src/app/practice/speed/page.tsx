import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ReadingTrainer } from "@/components/speed/reading-trainer";
import { ScanDrill, SkimDrill } from "@/components/speed/skim-scan";
import { getDb } from "@/db/client";
import { readingMaterial, scanRound, skimRound, speedHistory } from "@/db/speed";
import { TARGET_WPM } from "@/lib/speed/speed";
import { requireUserId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Speed" };

const TABS = [
  { key: "reading", label: "Reading speed" },
  { key: "skim", label: "Skimming" },
  { key: "scan", label: "Scanning" },
] as const;

export default async function SpeedPage({ searchParams }: PageProps<"/practice/speed">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-reading text-3xl font-semibold text-ink">Speed</h1>
      <p className="mt-1 text-muted">Read faster without losing the meaning, find the main idea quickly, and locate details in seconds.</p>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-xl bg-surface-2" />}>
        <SpeedContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SpeedContent({ searchParams }: { searchParams: PageProps<"/practice/speed">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "reading";
  const db = getDb();
  const history = await speedHistory(db, (await requireUserId()));

  return (
    <div className="mt-6 space-y-6">
      <div className="grid gap-3 sm:grid-cols-3" data-testid="speed-summary">
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Reading speed</p>
          <p className="font-reading text-3xl font-semibold text-ink" data-testid="current-wpm">
            {history.currentWpm ?? "—"} <span className="text-sm font-normal text-muted">WPM</span>
          </p>
          <p className="text-xs text-muted">Exam pace ≈ {TARGET_WPM} WPM · average of your last counted reads</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Skimming</p>
          <p className="font-reading text-3xl font-semibold text-ink">
            {history.skim.correct}/{history.skim.done}
          </p>
          <p className="text-xs text-muted">main ideas found</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Scanning</p>
          <p className="font-reading text-3xl font-semibold text-ink">
            {history.scan.correct}/{history.scan.done}
          </p>
          <p className="text-xs text-muted">{history.scan.avgMs ? `${Math.round(history.scan.avgMs / 1000)} s on average` : "details located"}</p>
        </div>
      </div>

      <nav className="flex gap-1 border-b border-line" aria-label="Speed drills">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/practice/speed?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === t.key ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "reading" && <ReadingTrainer initial={await readingMaterial(db, (await requireUserId()))} />}
      {tab === "skim" && <SkimDrill initial={await skimRound(db, (await requireUserId()))} />}
      {tab === "scan" && <ScanDrill initial={await scanRound(db, (await requireUserId()))} />}

      {tab === "reading" && history.readings.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold text-ink">Recent readings</h2>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface text-sm" data-testid="speed-history">
            {history.readings.map((r, k) => (
              <li key={k} className="flex items-center justify-between px-4 py-2">
                <span className="text-ink">
                  {r.wpm} WPM {r.kind === "repeated" && <span className="text-muted">· read {r.round}</span>}
                </span>
                <span className={r.counted ? "text-success" : "text-danger"}>
                  {r.correct}/{r.total} {r.counted ? "counted" : "not counted"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
