import type { KeyboardEvent } from "react";

/** Arrow keys for a radio group made of buttons: moves to the next or previous option and picks it. */
export function radioKeys(e: KeyboardEvent<HTMLElement>) {
  const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
  if (!step) return;
  const options = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]:not(:disabled)')];
  const at = options.indexOf(document.activeElement as HTMLButtonElement);
  if (at === -1) return;
  e.preventDefault();
  const next = options[(at + step + options.length) % options.length];
  next.focus();
  next.click();
}
