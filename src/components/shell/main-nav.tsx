"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DueBadge } from "@/components/vocab/due-badge";
import { IconBook, IconChevron, IconClasses, IconMore, IconPractice, IconProgress, IconToday, IconWords } from "./icons";

export const MORE = [
  { href: "/path", label: "My path" },
  { href: "/plan", label: "Study plan" },
  { href: "/skills", label: "Skill map" },
  { href: "/lessons", label: "Lessons" },
  { href: "/passages", label: "Passages" },
  { href: "/mistakes", label: "My mistakes" },
  { href: "/practice/speed", label: "Speed" },
  { href: "/mock", label: "Mock test" },
  { href: "/library", label: "Library" },
  { href: "/upload", label: "My material" },
];

type Role = "student" | "teacher";

function primary(role: Role) {
  // Teachers do not study in the app: no placement, practice, progress or words, only their classroom tools.
  if (role === "teacher")
    return [
      { href: "/teach", label: "Classes", icon: IconClasses, match: ["/", "/teach"] },
      { href: "/teach/passages", label: "Passages", icon: IconBook, match: ["/teach/passages"] },
      { href: "/upload", label: "My material", icon: IconPractice, match: ["/upload"] },
    ];
  return [
    { href: "/today", label: "Today", icon: IconToday, match: ["/", "/today"] },
    { href: "/practice", label: "Practice", icon: IconPractice, match: ["/practice", "/passages", "/lessons", "/mock", "/placement"] },
    { href: "/progress", label: "Progress", icon: IconProgress, match: ["/progress", "/skills", "/path"] },
    { href: "/words", label: "Words", icon: IconWords, match: ["/words"] },
  ];
}

const isActive = (path: string, match: string[]) => match.some((m) => path === m || (m !== "/" && path.startsWith(`${m}/`)));
/** Length of the longest entry of `match` that covers `path` (0 = none). */
const matchLength = (path: string, match: string[]) =>
  Math.max(0, ...match.filter((m) => path === m || (m !== "/" && path.startsWith(`${m}/`))).map((m) => m.length));
/** The primary item the path belongs to: the most specific match, so /teach/passages is "Passages", not "Classes". */
function activeHref(path: string, items: { href: string; match: string[] }[]) {
  let best: string | null = null;
  let len = 0;
  for (const item of items) {
    const l = matchLength(path, item.match);
    if (l > len) [best, len] = [item.href, l];
  }
  return best;
}

/** Desktop navigation (top bar). The phone gets <TabBar> instead. */
export function MainNav({ role, due }: { role: Role; due: number }) {
  const path = usePathname();
  const current = activeHref(path, primary(role));
  return (
    <div className="hidden items-center gap-1 text-sm md:flex" aria-label="Main">
      {primary(role).map((item) => {
        const active = item.href === current;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`relative flex h-10 items-center rounded-lg px-3 font-medium after:absolute after:inset-x-3 after:-bottom-[9px] after:h-1 after:origin-center after:rounded-full after:bg-highlight after:transition-transform after:duration-200 ${
              active ? "text-ink after:scale-x-100" : "text-muted after:scale-x-0 hover:bg-surface-2 hover:text-ink"
            }`}
          >
            {item.label}
            {item.href === "/words" && <DueBadge initial={due} />}
          </Link>
        );
      })}
      {role === "student" && <MoreMenu />}
    </div>
  );
}

/** Secondary pages under one "More" menu. Plain <details>, closed again after a choice or an outside click. */
function MoreMenu() {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  return (
    <details ref={ref} className="group relative">
      <summary className="flex h-10 cursor-pointer list-none items-center gap-1 rounded-lg px-3 font-medium text-muted hover:bg-surface-2 hover:text-ink [&::-webkit-details-marker]:hidden">
        More
        <IconChevron className="transition-transform duration-150 group-open:rotate-180" />
      </summary>
      <ul
        className="absolute right-0 z-50 mt-2 w-52 rounded-xl border border-line bg-surface p-1.5 shadow-lg"
        aria-label="More pages"
      >
        {MORE.map((m) => (
          <li key={m.href}>
            <Link
              href={m.href}
              onClick={() => ref.current && (ref.current.open = false)}
              className="flex h-10 items-center rounded-lg px-3 text-ink hover:bg-surface-2"
            >
              {m.label}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Phone navigation: a bottom tab bar within thumb reach, with "More" opening a sheet of the other pages. */
export function TabBar({ role, due }: { role: Role; due: number }) {
  const path = usePathname();
  const [sheet, setSheet] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- close the sheet after navigating
  useEffect(() => setSheet(false), [path]);
  const items = primary(role).slice(0, 4);
  const current = activeHref(path, items);
  const moreActive = MORE.some((m) => isActive(path, [m.href]));

  return (
    <>
      {sheet && (
        <div className="fixed inset-0 z-40 md:hidden" onClick={() => setSheet(false)}>
          <div className="absolute inset-0 bg-ink/20" style={{ animation: "fade-in 150ms ease-out" }} />
          <div
            className="absolute inset-x-3 rounded-2xl border border-line bg-surface p-2 shadow-lg"
            style={{ bottom: "calc(72px + env(safe-area-inset-bottom))", animation: "rise 200ms var(--ease-out)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <ul className="grid grid-cols-2 gap-1" aria-label="All pages">
              {MORE.map((m) => (
                <li key={m.href}>
                  <Link
                    href={m.href}
                    className={`flex h-12 items-center rounded-xl px-4 text-[15px] ${
                      isActive(path, [m.href]) ? "bg-accent-soft font-medium text-accent-strong" : "text-ink hover:bg-surface-2"
                    }`}
                  >
                    {m.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <ul className={`mx-auto grid h-16 max-w-md ${role === "teacher" ? "grid-cols-3" : "grid-cols-5"}`}>
          {items.map((item) => {
            const active = item.href === current;
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-full flex-col items-center justify-center gap-0.5 text-xs font-medium ${active ? "text-accent" : "text-muted"}`}
                >
                  <span className={`relative grid h-7 w-12 place-items-center rounded-full transition-colors duration-200 ${active ? "bg-highlight" : ""}`}>
                    <Icon />
                    {item.href === "/words" && due > 0 && (
                      <span className="absolute -right-0.5 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-marker-cyan px-1 text-xs font-semibold leading-none text-ink tabular-nums">
                        {due}
                      </span>
                    )}
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
          {role === "student" && (
          <li>
            <button
              type="button"
              onClick={() => setSheet((s) => !s)}
              aria-expanded={sheet}
              className={`flex h-full w-full flex-col items-center justify-center gap-0.5 text-xs font-medium ${sheet || moreActive ? "text-accent" : "text-muted"}`}
            >
              <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors duration-200 ${sheet || moreActive ? "bg-highlight" : ""}`}>
                <IconMore />
              </span>
              More
            </button>
          </li>
          )}
        </ul>
      </nav>
    </>
  );
}
