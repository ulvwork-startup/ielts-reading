"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * A date and time in the viewer's own time zone ("Fri 26 Dec, 23:59"). The server runs in UTC, so a due time
 * rendered there would be off by the viewer's offset; this renders in the browser (UTC text until hydrated).
 */
export function LocalTime({ t, withWeekday = true }: { t: number; withWeekday?: boolean }) {
  const browser = useSyncExternalStore(noop, () => true, () => false);
  const opts: Intl.DateTimeFormatOptions = {
    ...(withWeekday ? { weekday: "short" } : {}),
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    ...(browser ? {} : { timeZone: "UTC", timeZoneName: "short" }),
  };
  return (
    <time dateTime={new Date(t).toISOString()} suppressHydrationWarning>
      {new Date(t).toLocaleString("en-GB", opts)}
    </time>
  );
}
