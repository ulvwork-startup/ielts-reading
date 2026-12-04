import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthGate } from "@/components/auth/auth-gate";

export const metadata: Metadata = { title: "Create your account" };

export default function Page() {
  return (
    <div className="mx-auto max-w-sm px-4 py-12">
      <h1 className="font-reading text-3xl font-semibold text-ink">Create your account</h1>
      <p className="mt-2 text-sm text-muted">Students practise and join their class with a code. Teachers create classes, start a reading and see results live.</p>
      <div className="mt-6 rounded-xl border border-line bg-surface p-5">
        {/* Reads the session and ?next=: must be inside Suspense with Cache Components. */}
        <Suspense fallback={null}>
          <AuthGate mode="signup" />
        </Suspense>
      </div>
    </div>
  );
}
