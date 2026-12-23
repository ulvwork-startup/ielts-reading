import type { Confidence, ItemResponse } from "./types";

/**
 * Unsent answers, kept in this browser so a reload or a wrong tap does not wipe them. One draft per passage or
 * per class reading; removed on submit, after a day, and for everyone on sign-out (shared devices).
 */
export type Draft = {
  responses: Record<number, ItemResponse>;
  confidence: Record<number, Confidence>;
  timeMs: Record<number, number>;
  /** Time spent so far (self-timed practice continues from here). */
  elapsed: number;
  savedAt: number;
};

const PREFIX = "ielts:draft:";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function loadDraft(key: string, now = Date.now()): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(PREFIX + key) ?? "null") as Draft | null;
    if (!d || typeof d.responses !== "object" || now - d.savedAt > MAX_AGE_MS) return null;
    return d;
  } catch {
    return null;
  }
}

export function saveDraft(key: string, draft: Draft) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(draft));
  } catch {
    /* private mode or full storage: the answers still live on the page */
  }
}

export function clearDraft(key: string) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* nothing stored */
  }
}

export function clearAllDrafts() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
  } catch {
    /* nothing stored */
  }
}
