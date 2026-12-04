"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { SignOutButton } from "./auth-form";

/** Account menu: the teacher's classes or the student's classes, and sign out. */
export function UserMenu({ name, role }: { name: string; role: "student" | "teacher" }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  const links = role === "teacher" ? [{ href: "/teach", label: "My classes (teacher)" }] : [{ href: "/classes", label: "My classes" }];
  return (
    <details ref={ref} className="relative" data-testid="user-menu">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-strong">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <span className="max-w-28 truncate">{name}</span>
        <span className={`rounded px-1.5 py-0.5 text-xs ${role === "teacher" ? "bg-accent-soft text-accent-strong" : "bg-surface-2"}`} data-testid="role-badge">
          {role === "teacher" ? "Teacher" : "Student"}
        </span>
      </summary>
      <ul className="absolute right-0 z-40 mt-1 w-52 rounded-lg border border-line bg-surface p-1 shadow-lg" aria-label="Account">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              onClick={() => ref.current && (ref.current.open = false)}
              className="block rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink"
            >
              {l.label}
            </Link>
          </li>
        ))}
        <li>
          <SignOutButton />
        </li>
      </ul>
    </details>
  );
}
