"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

const MORE = [
  { href: "/path", label: "My path" },
  { href: "/plan", label: "Study plan" },
  { href: "/skills", label: "Skill map" },
  { href: "/lessons", label: "Lessons" },
  { href: "/passages", label: "Passages" },
  { href: "/mistakes", label: "My mistakes" },
  { href: "/practice/speed", label: "Speed" },
  { href: "/mock", label: "Mock test" },
  { href: "/library", label: "Library" },
];

/** Secondary pages under one "More" menu. Plain <details>, closed again after a choice or an outside click. */
export function NavMore() {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  return (
    <details ref={ref} className="relative">
      <summary className="cursor-pointer list-none rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink [&::-webkit-details-marker]:hidden">
        More ▾
      </summary>
      <ul className="absolute right-0 z-40 mt-1 w-44 rounded-lg border border-line bg-surface p-1 shadow-lg" aria-label="More pages">
        {MORE.map((m) => (
          <li key={m.href}>
            <Link
              href={m.href}
              onClick={() => ref.current && (ref.current.open = false)}
              className="block rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink"
            >
              {m.label}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
