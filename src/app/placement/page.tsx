import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PlacementFlow } from "@/components/placement/placement-flow";
import { getDb } from "@/db/client";
import { activePlacement, currentPlacementMaterial, latestPlacement, resultOf } from "@/db/placement";
import { requireUserId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Placement test" };

export default function PlacementPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">Placement test</h1>
      <p className="mt-1 mb-6 text-muted">Find your level in about 15 minutes. The test adapts to your answers.</p>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-surface-2" />}>
        <PlacementContent />
      </Suspense>
    </div>
  );
}

async function PlacementContent() {
  await connection();
  const db = getDb();
  const active = await activePlacement(db, (await requireUserId()));
  // An unfinished test resumes at its current question set.
  const material = active ? await currentPlacementMaterial(db, active) : null;
  const resume =
    active && material ? { testId: active.id, startedAt: active.startedAt.getTime(), step: active.steps.length + 1, material } : null;
  const last = await latestPlacement(db, (await requireUserId()));
  return <PlacementFlow resume={resume} last={last ? resultOf(last) : null} />;
}
