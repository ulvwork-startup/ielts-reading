"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { startMockAction } from "@/app/mock/actions";

export function StartMockButton() {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            try {
              const { id } = await startMockAction();
              router.push(`/mock/${id}`);
            } catch {
              setError("Could not start the test.");
            }
          })
        }
        className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
      >
        {pending ? "Preparing…" : "Start the 60-minute test"}
      </button>
      {error && <span className="text-sm text-danger">{error}</span>}
    </div>
  );
}
