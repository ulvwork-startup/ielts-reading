"use client";

import { useEffect, useState } from "react";

type Entry = { at: number; event: string; visibility: string; focus: boolean };

/** What would be reported: hidden page = "left the app" (reliable); blur while visible = "focus lost" (weak). */
const meaning = (e: Entry) =>
  e.visibility === "hidden" ? "→ left the app" : !e.focus && e.event === "blur" ? "→ focus lost (flag)" : e.event === "focus" || e.event === "visible" ? "→ back" : "";

export function SignalTest() {
  const [log, setLog] = useState<Entry[]>([]);
  const [now, setNow] = useState({ visibility: "visible", focus: true });

  useEffect(() => {
    const add = (event: string) => () => {
      const entry = { at: Date.now(), event, visibility: document.visibilityState, focus: document.hasFocus() };
      setNow({ visibility: entry.visibility, focus: entry.focus });
      setLog((l) => [entry, ...l].slice(0, 100));
    };
    const handlers: [EventTarget, string, () => void][] = [
      [document, "visibilitychange", () => add(document.visibilityState === "hidden" ? "hidden" : "visible")()],
      [window, "blur", add("blur")],
      [window, "focus", add("focus")],
      [window, "pagehide", add("pagehide")],
      [window, "pageshow", add("pageshow")],
      [document, "freeze", add("freeze")],
      [document, "resume", add("resume")],
    ];
    for (const [t, e, h] of handlers) t.addEventListener(e, h);
    add("loaded")();
    return () => {
      for (const [t, e, h] of handlers) t.removeEventListener(e, h);
    };
  }, []);

  return (
    <div className="mt-6" data-testid="signal-test">
      <p className="rounded-lg bg-surface-2 px-4 py-3 text-sm">
        Now: page <strong>{now.visibility}</strong>, focus <strong>{now.focus ? "yes" : "no"}</strong>
      </p>
      <div className="mt-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink">Log (newest first)</h2>
        <button type="button" onClick={() => setLog([])} className="text-sm text-accent hover:underline">
          Clear
        </button>
      </div>
      <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface font-mono text-xs" data-testid="signal-log">
        {log.map((e, i) => (
          <li key={i} className="flex justify-between gap-2 px-3 py-1.5">
            <span>
              {new Date(e.at).toLocaleTimeString("en-GB")}.{String(e.at % 1000).padStart(3, "0")} {e.event}
            </span>
            <span className="text-muted">{meaning(e)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
