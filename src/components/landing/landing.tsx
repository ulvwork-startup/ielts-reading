import Link from "next/link";
import { FeatureCluster } from "./feature-cluster";

/**
 * Public landing page (route type: home). Shown on "/" to signed-out visitors.
 * Story: promise → real facts → how a day works → for teachers → why it works → repeat the call to action.
 * Every claim here is true of the app today: no invented numbers or partners.
 */
export function Landing({ passages }: { passages: number }) {
  return (
    <div className="overflow-x-clip">
      <Hero passages={passages} />
      <HowItWorks />
      <ForTeachers />
      <Research />
      <FinalCta />
    </div>
  );
}

const primaryBtn =
  "group inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent px-6 font-medium text-surface hover:bg-accent-strong";
const secondaryBtn =
  "inline-flex h-12 items-center justify-center rounded-xl border border-line bg-surface px-6 font-medium text-ink hover:border-accent hover:text-accent";

function Arrow() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 20 20" fill="none" className="transition-transform duration-200 group-hover:translate-x-0.5">
      <path d="M4 10h11M11 5.5 15.5 10 11 14.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Hero({ passages }: { passages: number }) {
  const facts = [
    { v: String(passages), k: "original passages" },
    { v: "14", k: "question types" },
    { v: "4 → 9", k: "band path" },
  ];
  return (
    <section className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 sm:pb-24 sm:pt-16">
      <div className="relative overflow-hidden rounded-[2rem] border border-line bg-surface px-6 py-10 sm:px-12 sm:py-14">
        {/* A faint pool of ink behind the tiles. */}
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-[36rem] w-[36rem] rounded-full bg-[radial-gradient(closest-side,var(--accent-soft),transparent)] opacity-80" />
        <div className="relative grid items-center gap-12 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <p className="rise flex items-center gap-2 text-sm font-medium text-accent">
              <span aria-hidden className="h-2 w-2 rounded-full bg-highlight ring-2 ring-accent/30" />
              IELTS Academic Reading, nothing else
            </p>
            <h1
              className="rise mt-5 text-[2.5rem] font-semibold leading-[1.05] tracking-[-0.03em] text-ink sm:text-6xl"
              style={{ ["--i" as string]: 1 }}
            >
              Reading practice that learns from your mistakes.
            </h1>
            <p className="rise mt-6 max-w-xl text-lg leading-relaxed text-muted" style={{ ["--i" as string]: 2 }}>
              A 15-minute test finds your band. Then each day the coach picks the question type that costs you the most
              marks, teaches it from your own wrong answers and measures whether it worked.
            </p>
            <div className="rise mt-8 flex flex-col gap-3 sm:flex-row" style={{ ["--i" as string]: 3 }}>
              <Link href="/signup" className={primaryBtn}>
                Find your level
                <Arrow />
              </Link>
              <Link href="/signup?role=teacher" className={secondaryBtn}>
                Set up a class
              </Link>
            </div>
            <p className="rise mt-4 text-sm text-muted" style={{ ["--i" as string]: 4 }}>
              Free. Already have an account?{" "}
              <Link href="/login" className="font-medium text-accent hover:text-accent-strong">
                Sign in
              </Link>
            </p>
            <dl className="rise mt-10 grid grid-cols-3 divide-x divide-line border-t border-line pt-6" style={{ ["--i" as string]: 5 }}>
              {facts.map((f, i) => (
                <div key={f.k} className={i === 0 ? "pr-4" : "px-4"}>
                  <dt className="sr-only">{f.k}</dt>
                  <dd className="text-2xl font-semibold tracking-tight tabular-nums text-ink sm:text-3xl">{f.v}</dd>
                  <dd className="mt-1 text-sm leading-snug text-muted">{f.k}</dd>
                </div>
              ))}
            </dl>
          </div>
          <FeatureCluster />
        </div>
      </div>
    </section>
  );
}

const DAY = [
  {
    title: "Diagnose",
    text: "The coach reads your recent answers and names one focus, with the reason: “You confused NOT GIVEN with FALSE in 6 of your last 10.”",
  },
  {
    title: "Learn from your mistake",
    text: "One of your own wrong answers, solved step by step, with the proving sentence highlighted in the passage.",
  },
  {
    title: "Practise, then transfer",
    text: "Targeted questions a little above your level, then a timed full passage to see if it carries over to exam conditions.",
  },
  {
    title: "Measure",
    text: "Before and after on that question type, from your recorded answers. A weekly checkpoint changes the plan if nothing moves.",
  },
];

function HowItWorks() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24" aria-labelledby="how">
      <div className="max-w-2xl">
        <h2 id="how" className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          One button, about 20 minutes a day.
        </h2>
        <p className="mt-4 text-lg text-muted">Not more time on the app: the right practice for the point you are stuck on.</p>
      </div>
      <ol className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        {DAY.map((d, i) => (
          <li key={d.title} className="bg-surface p-6">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-accent-soft text-sm font-semibold tabular-nums text-accent-strong">
              {i + 1}
            </span>
            <h3 className="mt-5 font-semibold text-ink">{d.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{d.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const LIVE_ROWS = [
  { name: "Deniz", status: "Reading", tone: "bg-success/15 text-success", q: "Q7", done: 6 },
  { name: "Elif", status: "Left the app", tone: "bg-danger/15 text-danger", q: "Q3", done: 2 },
  { name: "Mert", status: "Focus lost", tone: "bg-warn text-warn-ink", q: "Q5", done: 4 },
  { name: "Ayla", status: "Submitted", tone: "bg-accent-soft text-accent-strong", q: "—", done: 13 },
];

function ForTeachers() {
  const points = [
    ["The answer key stays on the server", "Answers never reach the browser before a student submits, and the tutor stays closed during a class reading."],
    ["See the class as it reads", "Who is on which question, for how long, and who left the app, updated every few seconds."],
    ["Every student's real weak points", "A heat map of question types per student, and groups of who needs what, from their own answers."],
  ];
  return (
    <section className="border-y border-line bg-surface" aria-labelledby="teachers">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-2">
        <div>
          <h2 id="teachers" className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            For teachers: a class reading you can trust.
          </h2>
          <ul className="mt-8 space-y-6">
            {points.map(([t, d]) => (
              <li key={t} className="flex gap-4">
                <span aria-hidden className="mt-1.5 h-4 w-1.5 shrink-0 rounded-full bg-highlight ring-1 ring-ink/10" />
                <div>
                  <h3 className="font-semibold text-ink">{t}</h3>
                  <p className="mt-1 text-muted">{d}</p>
                </div>
              </li>
            ))}
          </ul>
          <Link href="/signup?role=teacher" className={`mt-8 ${secondaryBtn}`}>
            Create a teacher account
          </Link>
        </div>

        {/* A still of the live view, drawn with the app's own styles (sample names). */}
        <figure aria-label="Example of the live class view" className="rounded-2xl border border-line bg-bg p-4 sm:p-6">
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 font-medium text-ink">
              <span aria-hidden className="live-dot h-2 w-2 rounded-full bg-success" />
              Live · 12:40 left
            </span>
            <span className="text-muted">1/4 submitted</span>
          </div>
          <ul className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {LIVE_ROWS.map((r) => (
              <li key={r.name} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className="w-14 font-medium text-ink">{r.name}</span>
                <span className={`inline-flex h-7 items-center rounded-lg px-2.5 text-xs font-medium ${r.tone}`}>{r.status}</span>
                <span className="ml-auto w-8 text-right tabular-nums text-muted">{r.q}</span>
                <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-surface-2 sm:block">
                  <span className="fill-in block h-full rounded-full bg-accent" style={{ width: `${(r.done / 13) * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
          <figcaption className="mt-3 text-xs text-muted">Sample class. “Focus lost” is shown as a hint, never as proof.</figcaption>
        </figure>
      </div>
    </section>
  );
}

function Research() {
  const items = [
    ["Retrieval and spaced review", "You answer before you see the solution, and words come back on a forgetting curve.", "Dunlosky et al., 2013"],
    ["Worked examples from your own errors", "A solved example built from a question you got wrong, not a generic one.", "Worked-example effect: Sweller & Cooper, 1985"],
    ["Self-explanation", "After a wrong answer you explain it first; then the tutor helps.", "Chi et al., 1994"],
    ["Desirable difficulty", "Practice stays at 70–85% success: easy feels good but teaches little.", "Bjork, 1994; Ericsson et al., 1993"],
  ];
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24" aria-labelledby="research">
      <h2 id="research" className="max-w-2xl text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
        Built on what learning research shows works.
      </h2>
      <dl className="mt-12 grid gap-x-12 gap-y-10 sm:grid-cols-2">
        {items.map(([t, d, ref]) => (
          <div key={t} className="border-t border-line pt-6">
            <dt className="font-semibold text-ink">{t}</dt>
            <dd className="mt-2 text-muted">{d}</dd>
            <dd className="mt-2 text-sm text-muted/80">{ref}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 sm:pb-28">
      <div className="flex flex-col items-start justify-between gap-6 rounded-[2rem] bg-ink px-6 py-10 sm:flex-row sm:items-center sm:px-12 sm:py-12">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-surface sm:text-3xl">Find your band in 15 minutes.</h2>
          <p className="mt-2 text-surface/70">Then one clear focus every day, until Band 9.</p>
        </div>
        <Link
          href="/signup"
          className="group inline-flex h-12 shrink-0 items-center gap-2 rounded-xl bg-highlight px-6 font-medium text-[#171a22] hover:brightness-95"
        >
          Find your level
          <Arrow />
        </Link>
      </div>
    </section>
  );
}
