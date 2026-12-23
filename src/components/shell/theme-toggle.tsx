"use client";

import { useSyncExternalStore } from "react";

/**
 * Day / night switch in the header. The choice is saved per browser (localStorage "ielts:theme") and
 * set as html[data-theme]; THEME_SCRIPT applies it before first paint so the page never flashes.
 * Without a saved choice the site follows the device (prefers-color-scheme).
 */
const KEY = "ielts:theme";
const DARK = "(prefers-color-scheme: dark)";

/** Runs inline in <head>, before anything paints. Keep it tiny and dependency-free. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

function isDark() {
  const set = document.documentElement.dataset.theme;
  return set ? set === "dark" : window.matchMedia(DARK).matches;
}

function subscribe(cb: () => void) {
  const m = window.matchMedia(DARK);
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  m.addEventListener("change", cb);
  return () => {
    obs.disconnect();
    m.removeEventListener("change", cb);
  };
}

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next = isDark() ? "light" : "dark";
    const root = document.documentElement;
    const apply = () => {
      root.dataset.theme = next;
    };
    // The new theme opens as a circle from the switch; browsers without view transitions just switch.
    if (document.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const r = e.currentTarget.getBoundingClientRect();
      root.style.setProperty("--theme-x", `${r.left + r.width / 2}px`);
      root.style.setProperty("--theme-y", `${r.top + r.height / 2}px`);
      root.dataset.themeSwitch = "";
      document.startViewTransition(apply).finished.finally(() => delete root.dataset.themeSwitch);
    } else apply();
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* private mode: the choice lasts for this page only */
    }
  };
  const label = dark ? "Switch to light theme" : "Switch to dark theme";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink hover:bg-surface-2"
      data-testid="theme-toggle"
    >
      {dark ? (
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
        </svg>
      ) : (
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round">
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        </svg>
      )}
    </button>
  );
}
