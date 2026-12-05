import type { Metadata } from "next";
import { SavedPassages } from "@/components/pwa/saved-passages";

export const metadata: Metadata = { title: "Offline" };

/** Shown by the service worker when a page cannot load without a connection. Static: no database. */
export default function OfflinePage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16" data-testid="offline-page">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">You are offline</h1>
      <p className="mt-2 text-muted">This page needs a connection. Passages you opened before are saved on this device and can be read now.</p>
      <SavedPassages />
    </div>
  );
}
