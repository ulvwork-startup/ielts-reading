"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { submitAssignmentAction } from "@/app/classes/actions";
import { PracticeSession, type CoachedPassage } from "@/components/practice/practice-session";
import { HEARTBEAT_MS, type Presence } from "@/lib/classroom/classroom";
import type { PublicPassage } from "@/lib/practice/public";

type Props = {
  assignmentId: number;
  className: string;
  startedAt: number;
  timeLimitMs: number;
  kind?: "live" | "homework";
  passage: PublicPassage;
};

/** Presence now: hidden page = away (reliable); visible but not focused = unfocused (weak signal). */
function presenceNow(): Presence {
  if (document.visibilityState === "hidden") return "away";
  return document.hasFocus() ? "active" : "unfocused";
}

/**
 * A reading the teacher started (features 26, 28, 29). Same practice screen, plus live signals to the
 * teacher: current question, answered count, and leaving the app / losing focus. Only activity inside
 * this page is reported; nothing about other apps.
 */
export function ClassReading({ assignmentId, className, kind = "live", startedAt, timeLimitMs, passage }: Props) {
  const router = useRouter();
  const answered = useRef(0);
  const question = useRef<number | null>(null);
  const done = useRef(false);
  const [presence, setPresence] = useState<Presence>("active");
  const [ended, setEnded] = useState(false);
  const [sent, setSent] = useState(false);

  const send = useCallback(
    (p: Presence, beacon = false) => {
      if (done.current) return;
      const body = JSON.stringify({ assignmentId, currentQuestion: question.current, answered: answered.current, presence: p });
      // sendBeacon still delivers while the page is being hidden or closed.
      if (beacon && navigator.sendBeacon?.("/api/class/heartbeat", new Blob([body], { type: "application/json" }))) return;
      void fetch("/api/class/heartbeat", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true })
        .then(async (res) => {
          if (res.status === 409 && !done.current && ((await res.json()) as { ended?: boolean }).ended) setEnded(true);
        })
        .catch(() => {});
    },
    [assignmentId],
  );

  useEffect(() => {
    const onChange = () => {
      const p = presenceNow();
      setPresence(p);
      send(p, p === "away");
    };
    // Which question the student is on: the last question block they touched or focused.
    const onTouch = (e: Event) => {
      const target = e.target as Element | null;
      const el = target?.closest?.("[data-question]");
      // Gaps inside a table, summary or notes sit outside their question's list item; their label has the number.
      const label = target?.getAttribute?.("aria-label")?.match(/^Question (\d+)$/);
      const n = Number(el?.getAttribute("data-question") ?? label?.[1] ?? NaN);
      if (Number.isInteger(n) && n > 0 && n !== question.current) {
        question.current = n;
        send(presenceNow());
      }
    };
    document.addEventListener("visibilitychange", onChange);
    window.addEventListener("blur", onChange);
    window.addEventListener("focus", onChange);
    window.addEventListener("pagehide", onChange);
    document.addEventListener("focusin", onTouch);
    document.addEventListener("pointerdown", onTouch);
    send(presenceNow());
    const id = setInterval(() => send(presenceNow()), HEARTBEAT_MS);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onChange);
      window.removeEventListener("blur", onChange);
      window.removeEventListener("focus", onChange);
      window.removeEventListener("pagehide", onChange);
      document.removeEventListener("focusin", onTouch);
      document.removeEventListener("pointerdown", onTouch);
    };
  }, [send]);

  const onAnsweredChange = useCallback((n: number) => {
    answered.current = n;
  }, []);

  const coach: CoachedPassage = useMemo(
    () => ({
      submit: (payload) => submitAssignmentAction({ assignmentId, ...payload }),
      startedAt,
      timeLimitMs,
      ended,
      draftKey: `class-${assignmentId}-${startedAt}`,
      tutor: "after",
      label: `${kind === "homework" ? "Homework" : "Class reading"} · ${className}`,
      continueLabel: "Back to my classes",
      onContinue: () => router.push("/classes"),
      onAnsweredChange,
      onSubmitted: () => {
        done.current = true;
        setSent(true);
      },
    }),
    [assignmentId, className, ended, kind, onAnsweredChange, router, startedAt, timeLimitMs],
  );

  return (
    <>
      <p
        className="mx-auto mt-3 max-w-6xl px-4 text-xs text-muted"
        data-testid="class-monitor-note"
        data-presence={presence}
      >
        Your teacher sees your progress in this {kind === "homework" ? "homework" : "reading"} and when you leave this page. The AI tutor opens after you submit.
      </p>
      {ended && (
        <p role="status" className="mx-auto mt-3 max-w-6xl px-4" data-testid="class-ended">
          <span className="block border-t-2 border-ink bg-warn px-4 py-3 font-medium text-warn-ink">
            Your teacher ended this {kind === "homework" ? "homework" : "reading"}. {sent ? "The answers you had were sent." : "The answers you had are being sent."}
          </span>
        </p>
      )}
      <PracticeSession passage={passage} coach={coach} />
    </>
  );
}
