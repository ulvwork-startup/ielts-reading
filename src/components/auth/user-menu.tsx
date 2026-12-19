"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Avatar } from "@/components/profile/avatar";
import { SignOutButton } from "./auth-form";

/** Account menu: profile (feature 36), the teacher's or the student's classes, and sign out. */
export function UserMenu({
  name,
  image = null,
  role,
  reviewer = false,
}: {
  name: string;
  image?: string | null;
  role: "student" | "teacher";
  reviewer?: boolean;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  const links = [
    { href: "/profile", label: "My profile" },
    role === "teacher" ? { href: "/teach", label: "My classes (teacher)" } : { href: "/classes", label: "My classes" },
  ];
  // The content review page shows answer keys: only reviewers (REVIEW_EMAILS) get the link.
  if (reviewer) links.push({ href: "/review", label: "Content review" });
  return (
    <details ref={ref} className="relative" data-testid="user-menu">
      <summary
        className="flex h-10 cursor-pointer list-none items-center gap-2 rounded-full py-1 pl-1 pr-1 text-sm text-ink hover:bg-surface-2 sm:pr-3 [&::-webkit-details-marker]:hidden"
        aria-label={`Account: ${name}`}
      >
        <Avatar name={name} image={image} size={32} />
        <span className="hidden max-w-32 truncate font-medium sm:inline">{name}</span>
        <span className="sr-only sm:not-sr-only sm:text-xs sm:text-muted" data-testid="role-badge">
          {role === "teacher" ? "Teacher" : "Student"}
        </span>
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-60 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
        <div className="px-3 pb-2 pt-1.5">
          <p className="truncate text-sm font-medium text-ink">{name}</p>
          <p className="text-xs text-muted">{role === "teacher" ? "Teacher account" : "Student account"}</p>
        </div>
        <ul className="border-t border-line pt-1.5" aria-label="Account">
          {links.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                onClick={() => ref.current && (ref.current.open = false)}
                className="flex h-10 items-center rounded-lg px-3 text-sm text-ink hover:bg-surface-2"
              >
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <SignOutButton />
          </li>
        </ul>
      </div>
    </details>
  );
}
