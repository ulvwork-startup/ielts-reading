import Link from "next/link";
import { connection } from "next/server";
import { currentUser } from "@/lib/auth/session";
import { AuthForm, SignOutButton } from "./auth-form";

/**
 * Sign-in / sign-up form, unless someone is already signed in on this browser: then say who, and offer to
 * continue or sign out first. (Signing up while signed in used to switch accounts without anyone noticing.)
 */
export async function AuthGate({ mode }: { mode: "login" | "signup" }) {
  await connection();
  const user = await currentUser();
  if (!user) return <AuthForm mode={mode} />;
  return (
    <div className="space-y-4" data-testid="signed-in-notice">
      <p className="text-sm text-ink">
        You are signed in as <strong>{user.name}</strong> ({user.email}),{" "}
        <strong>{user.role === "teacher" ? "teacher" : "student"} account</strong>.
      </p>
      <Link
        href={user.role === "teacher" ? "/teach" : "/"}
        className="flex h-11 w-full items-center justify-center rounded-xl bg-accent px-4 font-medium text-surface hover:bg-accent-strong"
      >
        Continue as {user.name}
      </Link>
      <SignOutButton
        label={mode === "signup" ? "Sign out to create another account" : "Sign out to use another account"}
        className="flex h-11 w-full items-center justify-center rounded-xl border border-line bg-surface px-4 font-medium text-ink hover:border-accent"
      />
    </div>
  );
}
