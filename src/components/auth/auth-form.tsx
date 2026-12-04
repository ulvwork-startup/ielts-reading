"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { authClient } from "@/lib/auth/client";

/** Sign in or create an account. After success the user goes where they were heading (or home). */
export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [role, setRole] = useState<"student" | "teacher">("student");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const onSubmit = (form: FormData) => {
    setError(null);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    start(async () => {
      const res =
        mode === "signup"
          ? await authClient.signUp.email({ name: String(form.get("name") ?? "").trim(), email, password, role })
          : await authClient.signIn.email({ email, password });
      if (res.error) {
        setError(res.error.message ?? "Something went wrong. Try again.");
        return;
      }
      // Full page load, not router.replace: the client router may hold a cached redirect to /login.
      window.location.replace(mode === "signup" && role === "teacher" ? "/teach" : next);
    });
  };

  const field = "mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink focus:border-accent focus:outline-none";
  return (
    // onSubmit, not a form action: React resets a form after its action runs, which would wipe the email
    // after a wrong password.
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(new FormData(e.currentTarget));
      }}
      className="space-y-4" aria-label={mode === "signup" ? "Create account" : "Sign in"}>
      {mode === "signup" && (
        <>
          <fieldset>
            <legend className="text-sm font-medium text-ink">I am a</legend>
            <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Account type">
              {(["student", "teacher"] as const).map((r) => (
                <label
                  key={r}
                  className={`cursor-pointer rounded-lg border px-3 py-2 text-sm ${role === r ? "border-accent bg-accent-soft text-accent-strong" : "border-line text-muted"}`}
                >
                  <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} className="sr-only" />
                  {r === "student" ? "Student" : "Teacher"}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm font-medium text-ink">
            Name
            <input name="name" required maxLength={60} autoComplete="name" className={field} />
          </label>
        </>
      )}
      <label className="block text-sm font-medium text-ink">
        Email
        <input name="email" type="email" required autoComplete="email" className={field} />
      </label>
      <label className="block text-sm font-medium text-ink">
        Password
        <input
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          className={field}
        />
      </label>
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-accent px-4 py-2.5 font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
      >
        {pending ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
      </button>
      <p className="text-center text-sm text-muted">
        {mode === "signup" ? (
          <>
            Already have an account?{" "}
            <Link href={`/login${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-accent hover:underline">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New here?{" "}
            <Link href={`/signup${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-accent hover:underline">
              Create an account
            </Link>
          </>
        )}
      </p>
    </form>
  );
}

/** Only same-site paths, so a crafted link can't send people elsewhere after signing in. */
function safeNext(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export function SignOutButton() {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await authClient.signOut();
          // Full page load drops the client router cache, so the next person on a shared device sees nothing cached.
          window.location.replace("/login");
        })
      }
      className="block w-full rounded-md px-3 py-1.5 text-left text-muted hover:bg-surface-2 hover:text-ink"
    >
      Sign out
    </button>
  );
}
