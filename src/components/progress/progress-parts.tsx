import Link from "next/link";
import type { Recommendation } from "@/db/progress";
import { QUESTION_TYPE_LABELS, type QuestionType, type Skill } from "@/lib/content/schema";
import type { LessonProgress } from "@/lib/lessons/progress";
import { LESSONS, typeSlug } from "@/lib/lessons/content";
import { SKILL_PRACTICE_TYPES, type SkillEntry, type SkillMap } from "@/lib/progress/levels";

export const SKILL_LABELS: Record<Skill, string> = {
  skimming: "Skimming",
  scanning: "Scanning",
  detail: "Reading for detail",
  main_idea: "Main ideas",
  inference: "Inference",
  paraphrase: "Paraphrase recognition",
  vocabulary: "Vocabulary in context",
};

export const SKILL_HELP: Record<Skill, string> = {
  skimming: "Getting the gist of a paragraph quickly",
  scanning: "Finding names, numbers and key words fast",
  detail: "Understanding exactly what a sentence says",
  main_idea: "Seeing what a paragraph or text is mainly about",
  inference: "Working out what the writer implies or believes",
  paraphrase: "Matching question wording to different words in the text",
  vocabulary: "Understanding words from their context",
};

const pct = (m: number) => Math.round(m * 100);

/** One labelled mastery bar (0–100%); empty when there is no data yet. */
export function MasteryBar({
  label,
  hint,
  entry,
  weakest,
  testId,
}: {
  label: string;
  hint?: string;
  entry: SkillEntry<string>;
  weakest: boolean;
  testId: string;
}) {
  const value = entry.mastery;
  return (
    <li className="grid grid-cols-[minmax(0,11rem)_1fr_4.5rem] items-center gap-3 py-1.5 text-sm" data-testid={testId}>
      <span className="truncate text-ink" title={hint}>
        {weakest && (
          <span className="mr-1 text-danger" aria-label="Weakest area">
            ▼
          </span>
        )}
        {label}
      </span>
      <span
        className="relative h-2.5 rounded-full bg-surface-2"
        title={value === null ? `${label}: no answers yet` : `${label}: ${pct(value)}% mastery from ${entry.attempts} answers`}
      >
        {value !== null && (
          <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `max(4px, ${pct(value)}%)` }} />
        )}
        {/* 80% mastery mark */}
        <span className="absolute -top-1 bottom-[-4px] left-[80%] w-px bg-muted/50" aria-hidden />
      </span>
      <span className="text-right tabular-nums text-muted">
        {value === null ? "—" : `${pct(value)}%`}
        <span className="ml-1 text-[11px]">{value === null ? "" : `(${entry.attempts})`}</span>
      </span>
    </li>
  );
}

/** Sends the learner to the weakest area (feature 2): a lesson if not passed, else targeted passages. */
export function WeakestArea({
  map,
  lessons,
  focusPassage,
}: {
  map: SkillMap;
  lessons: LessonProgress[];
  focusPassage: Recommendation | null;
}) {
  const t = map.weakestType;
  const s = map.weakestSkill;
  if (!t && !s) {
    return (
      <div className="rounded-xl border border-dashed border-line bg-surface p-5 text-sm text-muted" data-testid="weakest-area">
        Answer at least a few questions of each kind (the placement test is the quickest way) and your weakest area will appear here.
      </div>
    );
  }
  const lessonPassed = (type: QuestionType) => lessons.find((l) => l.type === type)?.stage === "passed";

  return (
    <div className="rounded-xl border border-accent/40 bg-surface p-5" data-testid="weakest-area">
      <p className="text-xs font-semibold uppercase tracking-wide text-accent">Focus next</p>
      {t && (
        <div className="mt-2">
          <p className="text-ink">
            Weakest question type: <strong data-testid="weakest-type">{QUESTION_TYPE_LABELS[t.key]}</strong>{" "}
            <span className="text-muted">({pct(t.mastery!)}% mastery)</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {!lessonPassed(t.key) ? (
              <Link
                href={`/lessons/${typeSlug(t.key)}`}
                className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-surface hover:bg-accent-strong"
                data-testid="weakest-cta"
              >
                Take the {LESSONS[t.key].title} lesson
              </Link>
            ) : (
              <Link
                href={`/lessons/${typeSlug(t.key)}`}
                className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink hover:border-accent"
                data-testid="weakest-cta"
              >
                Review the strategy
              </Link>
            )}
            {focusPassage && (
              <Link
                href={`/passages/${focusPassage.slug}`}
                className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink hover:border-accent"
              >
                Practise it: {focusPassage.title} (Band {focusPassage.difficulty.toFixed(1)})
              </Link>
            )}
          </div>
        </div>
      )}
      {s && (
        <div className="mt-4">
          <p className="text-ink">
            Weakest sub-skill: <strong data-testid="weakest-skill">{SKILL_LABELS[s.key]}</strong>{" "}
            <span className="text-muted">({pct(s.mastery!)}%)</span>
          </p>
          <p className="mt-1 text-sm text-muted">
            {SKILL_HELP[s.key]}. Trained most by:{" "}
            {SKILL_PRACTICE_TYPES[s.key].map((type, i) => (
              <span key={type}>
                {i > 0 && ", "}
                <Link href={`/lessons/${typeSlug(type)}`} className="text-accent hover:underline">
                  {QUESTION_TYPE_LABELS[type]}
                </Link>
              </span>
            ))}
            .
          </p>
          {(s.key === "paraphrase" || s.key === "vocabulary") && (
            <Link href="/practice/paraphrase" className="mt-2 inline-flex rounded-lg border border-line px-3 py-1.5 text-sm text-ink hover:border-accent">
              Train it with the Paraphrase hunter
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

export function RecommendationList({ items }: { items: Recommendation[] }) {
  if (items.length === 0) return <p className="text-sm text-muted">You have practised every passage near your level. Try a mixed session.</p>;
  return (
    <ul className="grid gap-4 sm:grid-cols-3" data-testid="recommendations">
      {items.map((r) => (
        <li key={r.slug}>
          <Link
            href={`/passages/${r.slug}`}
            className="group flex h-full flex-col rounded-xl border border-line bg-surface p-4 transition hover:border-accent"
            data-testid="recommended-passage"
            data-slug-link={r.slug}
          >
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent-strong">Band {r.difficulty.toFixed(1)}</span>
              <span className="text-muted">{r.topic}</span>
            </div>
            <span className="font-reading text-lg font-semibold leading-snug text-ink group-hover:text-accent">{r.title}</span>
            <span className="mt-1 text-xs text-muted">{r.reason}</span>
            <span className="mt-auto pt-2 text-xs text-muted">
              {r.wordCount} words · {r.questionTypes.map((t) => QUESTION_TYPE_LABELS[t]).join(", ")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
