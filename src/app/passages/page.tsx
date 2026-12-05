import type { Metadata } from "next";
import { Suspense } from "react";
import { PassageList, PassageListSkeleton } from "@/components/passage-list";

export const metadata: Metadata = { title: "Passages" };

export default function PassagesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">Passages</h1>
      <p className="mt-1 text-muted">Ordered from easiest to hardest. Each band shows the level a passage suits.</p>
      <div className="mt-8">
        <Suspense fallback={<PassageListSkeleton />}>
          <PassageList />
        </Suspense>
      </div>
    </div>
  );
}
