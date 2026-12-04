"use client";

import { useActionState } from "react";
import { joinClassAction } from "@/app/classes/actions";

export function JoinClassForm() {
  const [state, action, pending] = useActionState(joinClassAction, null);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2" aria-label="Join a class">
      <label className="text-sm font-medium text-ink">
        Class code
        <input
          name="code"
          required
          maxLength={12}
          autoComplete="off"
          autoCapitalize="characters"
          placeholder="e.g. K7M2QX"
          className="mt-1 block w-40 rounded-lg border border-line bg-surface px-3 py-2 font-mono uppercase tracking-widest text-ink focus:border-accent focus:outline-none"
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-accent px-4 py-2 font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
      >
        {pending ? "Joining…" : "Join"}
      </button>
      {state && (
        <p role="status" className={`w-full text-sm ${state.ok ? "text-success" : "text-danger"}`}>
          {state.ok ? `You joined ${state.name}.` : state.error}
        </p>
      )}
    </form>
  );
}
