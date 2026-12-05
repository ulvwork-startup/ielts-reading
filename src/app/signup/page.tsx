import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthGate } from "@/components/auth/auth-gate";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata: Metadata = { title: "Create your account" };

export default function Page() {
  return (
    <AuthShell
      title="Create your account"
      text="Students practise and join their class with a code. Teachers create classes, start a reading and see results live."
    >
      {/* Reads the session and ?next=: must be inside Suspense with Cache Components. */}
      <Suspense fallback={null}>
        <AuthGate mode="signup" />
      </Suspense>
    </AuthShell>
  );
}
