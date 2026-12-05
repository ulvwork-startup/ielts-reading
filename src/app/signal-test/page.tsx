import type { Metadata } from "next";
import { SignalTest } from "@/components/classroom/signal-test";

export const metadata: Metadata = { title: "Signal test" };

/** Public page (no sign-in) for checking on a real phone which signals each action produces (feature 29). */
export default function SignalTestPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">Signal test</h1>
      <p className="mt-2 text-muted">
        Open this page on a phone, then try each action below and come back. The log shows what the browser reported,
        which is exactly what a teacher would see in a class reading.
      </p>
      <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-ink">
        <li>Switch to another tab, then back.</li>
        <li>Go to the home screen or another app (e.g. an AI app), then back.</li>
        <li>Hold the power button to open the assistant (Gemini), then close it.</li>
        <li>Pull down the notification shade, then close it.</li>
        <li>Lock the screen, then unlock.</li>
      </ol>
      <SignalTest />
    </div>
  );
}
