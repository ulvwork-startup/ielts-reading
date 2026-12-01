"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const READABLE = /^\/(passages|library)\/[a-z0-9-]+$/;

/**
 * Registers the service worker (production builds only) and asks it to keep the passage being
 * read, with the files the page already loaded, so it can be read offline later.
 */
export function ServiceWorker() {
  const pathname = usePathname();

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator) || !READABLE.test(pathname)) return;
    navigator.serviceWorker.ready.then((reg) => {
      const assets = performance
        .getEntriesByType("resource")
        .map((e) => e.name)
        .filter((n) => n.includes("/_next/static/"));
      reg.active?.postMessage({ type: "cache-page", page: pathname, assets });
    });
  }, [pathname]);

  return null;
}

/** A quiet banner while the browser is offline. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  if (!offline) return null;
  return (
    <div className="bg-surface-2 px-4 py-2 text-center text-sm text-ink" role="status" data-testid="offline-banner">
      You are offline. Passages you opened before can still be read; answers are checked when you are back online.
    </div>
  );
}
