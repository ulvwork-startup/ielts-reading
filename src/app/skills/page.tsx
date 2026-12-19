import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { MasteryBar, RecommendationList, SKILL_HELP, SKILL_LABELS, WeakestArea } from "@/components/progress/progress-parts";
import { getDb } from "@/db/client";
import { getLessonProgress } from "@/db/lessons";
import { getLevel, getSkillMap, recommendPassages } from "@/db/progress";
import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";
import { LEVELS, MIN_SKILL_ATTEMPTS } from "@/lib/progress/levels";
import { requireStudentId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Skill map" };

export default function SkillsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="display text-4xl sm:text-5xl text-ink">Skill map</h1>
      <p className="mt-1 text-muted">
        Mastery for every question type and reading sub-skill, from all your answers (recent answers count more). The line marks
        80%.
      </p>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-xl bg-surface-2" />}>
        <SkillsContent />
      </Suspense>
    </div>
  );
}

async function SkillsContent() {
  await connection();
  const db = getDb();
  const [map, lessons, level] = await Promise.all([getSkillMap(db, (await requireStudentId())), getLessonProgress(db, (await requireStudentId())), getLevel(db, (await requireStudentId()))]);
  const focus = map.weakestType
    ? (await recommendPassages(db, (await requireStudentId()), { level: level ?? LEVELS[0], focusType: map.weakestType.key, limit: 1 }))[0] ?? null
    : null;
  const noData = map.types.every((t) => t.mastery === null);

  return (
    <div className="mt-8 space-y-8">
      {noData && (
        <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6 text-sm" data-testid="skills-empty">
          <p className="text-ink">No answers yet.</p>
          <Link href="/placement" className="mt-2 inline-flex rounded-lg bg-accent px-4 py-2 font-medium text-surface hover:bg-accent-strong">
            Take the placement test
          </Link>
        </div>
      )}
      <WeakestArea map={map} lessons={lessons} focusPassage={focus?.questionTypes.includes(map.weakestType!.key) ? focus : null} />

      <div className="grid gap-8 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-labelledby="types-h">
          <h2 id="types-h" className="font-semibold text-ink">
            Question types
          </h2>
          <ul className="mt-3" data-testid="skill-types">
            {map.types.map((e) => (
              <MasteryBar
                key={e.key}
                label={QUESTION_TYPE_LABELS[e.key]}
                entry={e}
                weakest={map.weakestType?.key === e.key}
                testId={`skill-type-${e.key}`}
              />
            ))}
          </ul>
        </section>
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-labelledby="skills-h">
          <h2 id="skills-h" className="font-semibold text-ink">
            Sub-skills
          </h2>
          <ul className="mt-3" data-testid="skill-skills">
            {map.skills.map((e) => (
              <MasteryBar
                key={e.key}
                label={SKILL_LABELS[e.key]}
                hint={SKILL_HELP[e.key]}
                entry={e}
                weakest={map.weakestSkill?.key === e.key}
                testId={`skill-sub-${e.key}`}
              />
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted">
            Numbers in brackets are answers counted. An area needs at least {MIN_SKILL_ATTEMPTS} answers before it can be called your weakest. ▼ marks
            the weakest area.
          </p>
        </section>
      </div>

      {focus && !noData && (
        <section>
          <h2 className="mb-3 font-semibold text-ink">Practise your weakest type at your level</h2>
          <RecommendationList items={[focus]} />
        </section>
      )}
    </div>
  );
}
