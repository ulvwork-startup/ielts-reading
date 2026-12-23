import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { getLessonProgress } from "@/db/lessons";
import { listMocks } from "@/db/mock";
import { mistakeCounts } from "@/db/practice";
import { getLevel, recommendPassages } from "@/db/progress";
import { speedHistory } from "@/db/speed";
import { requireStudentId } from "@/lib/auth/session";
import { QUESTION_TYPE_LABELS } from "@/lib/content/schema";
import { CORE_LESSONS, LESSON_ORDER, typeSlug } from "@/lib/lessons/content";
import { mixedUnlocked } from "@/lib/lessons/progress";

export const metadata: Metadata = { title: "Practice" };

/**
 * Everything outside the daily coached session (Pattern 4, dashboard): one recommended next step,
 * then every practice area with the learner's own state on it. Nothing is edited here.
 */
export default function PracticeHub() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6">
      <h1 className="display text-4xl sm:text-5xl text-ink">Practice</h1>
      <p className="mt-2 max-w-2xl text-lg text-muted">
        <Link href="/" className="text-accent hover:underline">
          Today&apos;s session
        </Link>{" "}
        chooses for you. Here you choose yourself.
      </p>
      <Suspense fallback={<HubSkeleton />}>
        <Hub />
      </Suspense>
    </div>
  );
}

function HubSkeleton() {
  return (
    <div className="mt-8 space-y-6" aria-busy aria-label="Loading">
      <div className="h-36 animate-pulse rounded-2xl border border-line bg-surface" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-2xl border border-line bg-surface" />
        <div className="h-72 animate-pulse rounded-2xl border border-line bg-surface" />
      </div>
    </div>
  );
}

type Row = { href: string; label: string; status: string; detail?: string; strong?: boolean };

async function Hub() {
  await connection();
  const db = getDb();
  const userId = await requireStudentId();
  const level = await getLevel(db, userId);
  const [lessons, mistakes, rec, speed, mocks] = await Promise.all([
    getLessonProgress(db, userId),
    mistakeCounts(db, userId),
    level !== null ? recommendPassages(db, userId, { level, limit: 1 }) : Promise.resolve([]),
    speedHistory(db, userId),
    listMocks(db, userId),
  ]);

  const passed = lessons.filter((l) => l.stage === "passed").length;
  const nextLesson = LESSON_ORDER.map((t) => lessons.find((l) => l.type === t)).find((l) => l && l.stage !== "passed") ?? null;
  const coreLeft = CORE_LESSONS.filter((t) => lessons.find((l) => l.type === t)?.stage !== "passed").length;
  const unlocked = mixedUnlocked(lessons);
  const passage = rec[0] ?? null;
  const mock = mocks[0] ?? null;

  // The one recommended next step: due mistakes first (retrieval with spacing), then the next lesson, then a passage at level.
  const next: { href: string; kicker: string; title: string; text: string; cta: string } | null =
    mistakes.due > 0
      ? {
          href: "/mistakes",
          kicker: "Recommended next",
          title: `Retry ${mistakes.due} mistake${mistakes.due === 1 ? "" : "s"}`,
          text: "They are due today. Answering them again, a day later, is what makes the correction stick.",
          cta: "Retry mistakes",
        }
      : nextLesson
        ? {
            href: `/lessons/${typeSlug(nextLesson.type)}`,
            kicker: "Recommended next",
            title: `Lesson: ${QUESTION_TYPE_LABELS[nextLesson.type]}`,
            text:
              nextLesson.stage === "example"
                ? "Start with a worked example, then practise with hints, then on your own."
                : `You are at the ${nextLesson.stage} step. Pass it at 80% to finish the lesson.`,
            cta: nextLesson.stage === "example" ? "Start the lesson" : "Continue the lesson",
          }
        : passage
          ? {
              href: `/passages/${passage.slug}`,
              kicker: `Recommended passage · Band ${passage.difficulty.toFixed(1)}`,
              title: passage.title,
              text: passage.reason,
              cta: "Read it",
            }
          : null;

  const learn: Row[] = [
    {
      href: "/lessons",
      label: "Lessons",
      status: `${passed} / ${lessons.length} passed`,
      detail: nextLesson ? `Next: ${QUESTION_TYPE_LABELS[nextLesson.type]}` : "All lessons passed",
    },
    {
      href: "/passages",
      label: "Passages",
      status: level !== null ? `Band ${level.toFixed(1)}` : "All bands",
      detail: passage ? `Next: ${passage.title}` : "Full passages with evidence feedback",
    },
    {
      href: "/practice/mixed",
      label: "Mixed practice",
      status: unlocked ? "Unlocked" : `${coreLeft} core lesson${coreLeft === 1 ? "" : "s"} to go`,
      detail: "Question types mixed, as in the exam",
    },
    {
      href: "/mistakes",
      label: "My mistakes",
      status: mistakes.due > 0 ? `${mistakes.due} due` : "None due",
      detail: `${mistakes.total} in your error log`,
      strong: mistakes.due > 0,
    },
  ];
  const skills: Row[] = [
    { href: "/practice/paraphrase", label: "Paraphrase hunter", status: "Quick rounds", detail: "Match question wording to the text" },
    {
      href: "/practice/speed",
      label: "Speed",
      status: speed.currentWpm !== null ? `${speed.currentWpm} wpm` : "Not measured",
      detail: "Reading speed, checked for comprehension",
    },
    { href: "/library", label: "Library", status: "No questions", detail: "Easy passages to read for pleasure" },
    { href: "/upload", label: "My material", status: "Upload", detail: "A photo or PDF of a passage from your book" },
  ];
  const exam: Row[] = [
    {
      href: "/mock",
      label: "Mock test",
      status: mock?.band != null ? `Band ${mock.band.toFixed(1)}` : "Not taken",
      detail: mock ? `Last: ${mock.startedAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · 60 minutes, 40 questions` : "60 minutes, 3 passages, 40 questions",
    },
    {
      href: "/placement",
      label: "Placement test",
      status: level !== null ? `Now at Band ${level.toFixed(1)}` : "Not taken",
      detail: "Re-check your level in about 15 minutes",
    },
  ];

  const language: Row[] = [
    { href: "/practice/vocabulary", label: "Vocabulary test", status: "15 questions", detail: "Word formation, gap fill, phrasal verbs, collocations" },
  ];

  return (
    <div className="mt-10 space-y-14">
      {next && (
        <section className="rise" data-testid="practice-next" aria-labelledby="next-title">
          <p className="text-base font-medium text-ink">{next.kicker}</p>
          <h2 id="next-title" className="display mt-2 max-w-4xl text-4xl text-ink sm:text-6xl">
            <span className="marker-full draw">{next.title}</span>
          </h2>
          <div className="mt-6 flex flex-col gap-6 border-t-2 border-ink pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-xl font-reading text-xl leading-relaxed text-ink">{next.text}</p>
            <Link
              href={next.href}
              className="group inline-flex h-14 shrink-0 items-center justify-center gap-3 rounded-full bg-ink px-7 font-semibold text-highlight hover:bg-black"
            >
              {next.cta}
              <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" className="transition-transform duration-200 group-hover:translate-x-0.5">
                <path d="M4 10h11M11 5.5 15.5 10 11 14.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-2 lg:gap-16">
        <div className="min-w-0 space-y-12">
          <RowList title="Learn and practise" rows={learn} i={1} />
          <RowList title="Vocabulary" rows={language} i={4} />
        </div>
        <div className="min-w-0 space-y-12">
          <RowList title="Skills and speed" rows={skills} i={2} />
          <RowList title="Exam" rows={exam} i={3} />
        </div>
      </div>
    </div>
  );
}

function RowList({ title, rows, i }: { title: string; rows: Row[]; i: number }) {
  return (
    <section className="rise min-w-0" style={{ ["--i" as string]: i }} aria-labelledby={`h-${i}`}>
      <h2 id={`h-${i}`} className="text-lg font-semibold text-ink">
        {title}
      </h2>
      <ul className="mt-3 border-t-2 border-ink">
        {rows.map((r) => (
          <li key={r.href} className="border-b border-line">
            <Link href={r.href} className="group flex items-center gap-4 py-4 sm:px-2">
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-semibold text-ink"><span className="row-title">{r.label}</span></span>
                {r.detail && <span className="mt-0.5 block truncate text-sm text-muted">{r.detail}</span>}
              </span>
              <span
                className={`shrink-0 text-right text-sm font-medium tabular-nums text-ink ${r.strong ? "underline decoration-marker-pink decoration-[5px] underline-offset-4" : ""}`}
              >
                {r.status}
              </span>
              <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" className="shrink-0 text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-ink">
                <path d="M8 5l5 5-5 5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
