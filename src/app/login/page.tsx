import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthGate } from "@/components/auth/auth-gate";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  return (
    <AuthShell title="Sign in" text="Welcome back. Your practice, words and progress are saved to your account.">
      {/* Reads the session and ?next=: must be inside Suspense with Cache Components. */}
      <Suspense fallback={null}>
        <AuthGate mode="login" />
      </Suspense>
    </AuthShell>
  );
}
