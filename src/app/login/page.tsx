import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  return (
    <div className="mx-auto max-w-sm px-4 py-12">
      <h1 className="font-reading text-3xl font-semibold text-ink">Sign in</h1>
      <p className="mt-2 text-sm text-muted">Welcome back. Your practice, words and progress are saved to your account.</p>
      <div className="mt-6 rounded-xl border border-line bg-surface p-5">
        {/* Reads ?next= from the URL: must be inside Suspense with Cache Components. */}
        <Suspense fallback={null}>
          <AuthForm mode="login" />
        </Suspense>
      </div>
    </div>
  );
}
