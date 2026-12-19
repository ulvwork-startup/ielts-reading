import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { LessonFlow } from "@/components/lessons/lesson-flow";
import { getDb } from "@/db/client";
import { fullGroup, getLessonProgress, groupMaterial, groupRefs } from "@/db/lessons";
import { QUESTION_TYPES, type QuestionType } from "@/lib/content/schema";
import { LESSONS } from "@/lib/lessons/content";
import { pickLessonGroups } from "@/lib/lessons/progress";
import { requireStudentId } from "@/lib/auth/session";

/** URL uses dashes: /lessons/true-false-not-given */
const toType = (slug: string) => slug.replace(/-/g, "_") as QuestionType;

export default function LessonPage(props: PageProps<"/lessons/[type]">) {
  return (
    <Suspense fallback={<div className="mx-auto mt-10 h-96 max-w-6xl animate-pulse rounded-xl bg-surface-2" />}>
      <LessonView params={props.params} />
    </Suspense>
  );
}

async function LessonView({ params }: { params: PageProps<"/lessons/[type]">["params"] }) {
  await connection();
  const type = toType((await params).type);
  if (!QUESTION_TYPES.includes(type)) notFound();

  const db = getDb();
  const progress = (await getLessonProgress(db, (await requireStudentId()))).find((p) => p.type === type)!;
  const picks = pickLessonGroups(await groupRefs(db, type), progress.attempts);
  if (!picks) notFound();

  const [example, guided, independent] = await Promise.all([
    fullGroup(db, picks.example),
    groupMaterial(db, picks.guided),
    groupMaterial(db, picks.independent),
  ]);
  if (!example || !guided || !independent) notFound();

  return (
    <LessonFlow
      content={LESSONS[type]}
      progress={progress}
      example={{ passage: example.passage, group: example.group }}
      guided={guided}
      independent={independent}
    />
  );
}
