/**
 * A number that counts up to its value once, on load. CSS only (a registered integer property, see globals.css):
 * no hydration flash, works in server components, and screen readers and tests read the real number.
 */
export function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  return (
    <span className="count-up" style={{ ["--to" as string]: Math.round(value) }}>
      <span className="sr-only">
        {Math.round(value)}
        {suffix}
      </span>
      <span aria-hidden className="count-up-digits" data-suffix={suffix} />
    </span>
  );
}
