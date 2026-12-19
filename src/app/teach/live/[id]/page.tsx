import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { LiveMonitor } from "@/components/classroom/live-monitor";
import { getDb } from "@/db/client";
import { liveView } from "@/db/classes";
import { requireTeacher } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Live class reading" };

export default function LivePage(props: PageProps<"/teach/live/[id]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Suspense fallback={<div className="h-80 animate-pulse rounded-xl bg-surface-2" />}>
        <Live params={props.params} />
      </Suspense>
    </div>
  );
}

async function Live({ params }: { params: PageProps<"/teach/live/[id]">["params"] }) {
  await connection();
  const teacher = await requireTeacher();
  const id = Number((await params).id);
  // Null unless this teacher owns the class.
  const view = Number.isInteger(id) ? await liveView(getDb(), teacher.id, id) : null;
  if (!view) notFound();
  return (
    <>
      <Link href={`/teach/classes/${view.classId}`} className="text-sm text-muted hover:text-accent">
        ← {view.className}
      </Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-accent">
            {view.kind === "homework"
              ? view.status === "open"
                ? "Homework"
                : "Homework (closed)"
              : view.status === "open"
                ? "Live class reading"
                : "Class reading (closed)"}
          </p>
          <h1 className="display text-4xl sm:text-5xl text-ink">{view.title}</h1>
          <p className="mt-1 text-sm text-muted">
            {view.band === null ? "Own material" : `Band ${view.band.toFixed(1)}`} · {view.totalQuestions} questions · {Math.round(view.timeLimitMs / 60_000)} minutes{view.kind === "homework" ? " each" : ""} · class code{" "}
            <span className="font-mono tracking-widest text-ink">{view.code}</span>
          </p>
        </div>
      </div>
      <div className="mt-6">
        <LiveMonitor initial={view} />
      </div>
    </>
  );
}
