import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthGate } from "@/components/auth/auth-gate";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  return (
    <div className="mx-auto max-w-sm px-4 py-12">
      <h1 className="font-reading text-3xl font-semibold text-ink">Sign in</h1>
      <p className="mt-2 text-sm text-muted">Welcome back. Your practice, words and progress are saved to your account.</p>
      <div className="mt-6 rounded-xl border border-line bg-surface p-5">
        {/* Reads the session and ?next=: must be inside Suspense with Cache Components. */}
        <Suspense fallback={null}>
          <AuthGate mode="login" />
        </Suspense>
      </div>
    </div>
  );
}
