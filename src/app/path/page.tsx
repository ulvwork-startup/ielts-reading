import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { startAtFirstLevelAction } from "@/app/placement/actions";
import { RecommendationList, WeakestArea } from "@/components/progress/progress-parts";
import { getDb } from "@/db/client";
import { getLessonProgress } from "@/db/lessons";
import { latestPlacement } from "@/db/placement";
import { getPath, getSkillMap, recommendPassages } from "@/db/progress";
import { LEVELS, MASTERY_WINDOW, MIN_MARKS, TOP_LEVEL } from "@/lib/progress/levels";
import { requireStudentId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "My path" };

export default function PathPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="display text-4xl sm:text-5xl text-ink">My path</h1>
      <p className="mt-1 text-muted">One level at a time, from Band {LEVELS[0].toFixed(1)} to Band 9. Show mastery at your level to unlock the next.</p>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-xl bg-surface-2" />}>
        <PathContent />
      </Suspense>
    </div>
  );
}

async function startAtFirstLevel() {
  "use server";
  await startAtFirstLevelAction();
  redirect("/path");
}

async function PathContent() {
  await connection();
  const db = getDb();
  const path = await getPath(db, (await requireStudentId()));

  if (path.level === null) {
    return (
      <div className="mt-8 rounded-2xl border border-line bg-surface p-6 sm:p-8" data-testid="path-unplaced">
        <p className="font-semibold text-ink">Find your starting level first</p>
        <p className="mt-1 text-sm text-muted">The 15-minute placement test puts you on the level that fits you, so you neither waste time nor get lost.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link href="/placement" className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface hover:bg-accent-strong">
            Take the placement test
          </Link>
          <form action={startAtFirstLevel}>
            <button type="submit" className="rounded-lg border border-line px-4 py-2 text-sm text-ink hover:border-accent">
              Skip and start at Band {LEVELS[0].toFixed(1)}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const [map, lessons, placement] = await Promise.all([
    getSkillMap(db, (await requireStudentId())),
    getLessonProgress(db, (await requireStudentId())),
    latestPlacement(db, (await requireStudentId())),
  ]);
  const recs = await recommendPassages(db, (await requireStudentId()), { level: path.level, focusType: map.weakestType?.key ?? null, limit: 3 });
  const focus = recs.find((r) => map.weakestType && r.questionTypes.includes(map.weakestType.key)) ?? null;
  const s = path.status;

  return (
    <div className="mt-8 space-y-8">
      {/* Level ladder */}
      <ol className="flex flex-wrap gap-2" data-testid="level-ladder" aria-label="Levels">
        {path.levels.map((l) => (
          <li
            key={l.band}
            data-state={l.state}
            className={`flex min-w-16 flex-col items-center rounded-lg border px-3 py-2 text-sm ${
              l.state === "current"
                ? "border-accent bg-accent text-surface"
                : l.state === "done"
                  ? "border-line bg-accent-soft text-accent-strong"
                  : "border-line bg-surface text-muted"
            }`}
          >
            <span className="font-semibold tabular-nums">{l.band.toFixed(1)}</span>
            <span className="text-xs">{l.state === "done" ? "✓ done" : l.state === "current" ? "you are here" : "🔒"}</span>
          </li>
        ))}
      </ol>

      {path.complete ? (
        <section className="rounded-xl border border-accent/40 bg-surface p-6" data-testid="path-complete">
          <p className="font-reading text-2xl font-semibold text-ink">Path complete: Band {TOP_LEVEL}</p>
          <p className="mt-1 text-sm text-muted">You have mastered the hardest passages. Keep sharp with mixed practice and full mock tests.</p>
        </section>
      ) : (
        s && (
          <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8" data-testid="level-status">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-2xl font-semibold tracking-tight text-ink" data-testid="current-level">
                Level: Band {s.level.toFixed(1)}
              </h2>
              <span className="text-sm text-muted">
                Next: Band {path.next?.toFixed(1)} unlocks at {Math.round(s.threshold * 100)}% accuracy
              </span>
            </div>
            <div className="mt-4">
              <div className="relative h-3 rounded-full bg-surface-2" title="Recent accuracy at this level">
                {s.accuracy !== null && (
                  <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `max(4px, ${Math.round(s.accuracy * 100)}%)` }} />
                )}
                <span className="absolute -top-1 bottom-[-4px] w-0.5 bg-ink" style={{ left: `${s.threshold * 100}%` }} aria-hidden />
              </div>
              <p className="mt-2 text-sm text-ink" data-testid="level-accuracy">
                {s.accuracy === null
                  ? `No answers at Band ${s.level.toFixed(1)} yet.`
                  : `Recent accuracy at this level: ${Math.round(s.accuracy * 100)}% (${s.earned}/${s.counted} marks).`}{" "}
                <span className="text-muted">
                  {s.needMore > 0
                    ? `Answer ${s.needMore} more question${s.needMore === 1 ? "" : "s"} at this level before it can be passed.`
                    : `Your last ${Math.min(s.counted, MASTERY_WINDOW)} marks here count (at least ${MIN_MARKS}).`}
                </span>
              </p>
            </div>
          </section>
        )
      )}

      <section>
        <h2 className="mb-3 font-semibold text-ink">Recommended passages</h2>
        <RecommendationList items={recs} />
      </section>

      <WeakestArea map={map} lessons={lessons} focusPassage={focus} />

      <p className="text-sm text-muted">
        {placement ? `Placed at band ${placement.band?.toFixed(1)} (${placement.cefr}) on ${placement.finishedAt?.toLocaleDateString("en-GB")}. ` : ""}
        <Link href="/placement" className="text-accent hover:underline">
          {placement ? "Retake the placement test" : "Take the placement test"}
        </Link>{" "}
        · <Link href="/skills" className="text-accent hover:underline">Skill map</Link>
      </p>
    </div>
  );
}
