"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { authClient } from "@/lib/auth/client";
import { safeNext } from "@/lib/auth/next-path";
import { clearAllDrafts } from "@/lib/practice/draft";

/** Sign in or create an account. After success the user goes where they were heading (or home). */
export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  // /signup?role=teacher (from the landing page) preselects the teacher account.
  const [role, setRole] = useState<"student" | "teacher">(params.get("role") === "teacher" ? "teacher" : "student");
  const [error, setError] = useState<{ text: string; signIn?: boolean } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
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
        const code = res.error.code ?? "";
        if (code.startsWith("USER_ALREADY_EXISTS"))
          setError({ text: "An account with this email already exists. Sign in instead.", signIn: true });
        else if (code === "INVALID_EMAIL_OR_PASSWORD")
          setError({ text: "Email or password is wrong. Check the password (tick Show password to see it)." });
        else if (code === "INVALID_EMAIL" || /\bemail\b/i.test(res.error.message ?? ""))
          setError({ text: "That email address is not complete. Write it like name@example.com." });
        else setError({ text: res.error.message ?? "Something went wrong. Try again." });
        return;
      }
      // Full page load, not router.replace: the client router may hold a cached redirect to /login.
      window.location.replace(mode === "signup" && role === "teacher" ? "/teach" : next);
    });
  };

  const field = "mt-1.5 h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-base text-ink hover:border-muted/50 focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15";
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
            <div className="mt-1.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Account type">
              {(["student", "teacher"] as const).map((r) => (
                <label
                  key={r}
                  className={`flex h-11 cursor-pointer items-center justify-center rounded-xl border text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${role === r ? "border-accent bg-accent-soft text-accent-strong" : "border-line bg-surface text-muted hover:text-ink"}`}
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
          type={showPassword ? "text" : "password"}
          required
          minLength={8}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          className={field}
        />
      </label>
      <label className="flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
        Show password
      </label>
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error.text}{" "}
          {error.signIn && (
            <Link href={`/login${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium underline">
              Go to sign in
            </Link>
          )}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="h-11 w-full rounded-xl bg-accent px-4 font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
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

export function SignOutButton({ className, label = "Sign out" }: { className?: string; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await authClient.signOut();
          clearAllDrafts();
          // Full page load drops the client router cache, so the next person on a shared device sees nothing cached.
          window.location.replace("/login");
        })
      }
      className={className ?? "flex h-10 w-full items-center rounded-lg px-3 text-left text-sm text-muted hover:bg-surface-2 hover:text-danger"}
    >
      {label}
    </button>
  );
}
