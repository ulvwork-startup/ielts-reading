"use client";

import { useEffect, useState } from "react";

/** Lists the passages the service worker has saved for offline reading. */
export function SavedPassages() {
  const [paths, setPaths] = useState<string[] | null>(null);
  useEffect(() => {
    if (!("caches" in window)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no Cache API in this browser
      setPaths([]);
      return;
    }
    caches
      .keys()
      .then(async (keys) => {
        const out: string[] = [];
        for (const k of keys.filter((x) => x.startsWith("pages-"))) {
          const c = await caches.open(k);
          for (const r of await c.keys()) {
            const p = new URL(r.url).pathname;
            if (/^\/(passages|library)\//.test(p)) out.push(p);
          }
        }
        setPaths([...new Set(out)].sort());
      })
      .catch(() => setPaths([]));
  }, []);

  if (paths === null) return null;
  if (paths.length === 0) return <p className="mt-6 text-sm text-muted">No passages saved yet. Open a passage while online to keep it for later.</p>;
  return (
    <ul className="mt-6 space-y-2" data-testid="saved-passages">
      {paths.map((p) => (
        <li key={p}>
          {/* A plain link: a full page load lets the service worker serve the saved copy. */}
          <a href={p} className="text-accent hover:underline">
            {p
              .split("/")
              .pop()!
              .replace(/-/g, " ")
              .replace(/^./, (c) => c.toUpperCase())}
          </a>
        </li>
      ))}
    </ul>
  );
}
