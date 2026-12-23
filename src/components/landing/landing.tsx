import Link from "next/link";
import { InView } from "@/components/motion/in-view";
import { DayStory } from "./day-story";
import { EvidenceDemo } from "./evidence-demo";
import { LiveClass } from "./live-class";

/**
 * Public landing page (route type: home). Shown on "/" to signed-out visitors, in the same highlighter language
 * as the app (docs/DESIGN.md). Story: try one question → one coached day → for teachers → why it works → start.
 * Every claim here is true of the app today: no invented numbers or partners; sample data is labelled.
 */
export function Landing({ passages }: { passages: number }) {
  return (
    <div className="overflow-x-clip">
      <Hero passages={passages} />
      <Day />
      <ForTeachers />
      <Research />
      <FinalCta />
    </div>
  );
}

const pill = "group inline-flex h-14 items-center justify-center gap-3 rounded-full px-7 font-semibold";

function Arrow() {
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" className="transition-transform duration-200 group-hover:translate-x-0.5">
      <path d="M4 10h11M11 5.5 15.5 10 11 14.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Hero({ passages }: { passages: number }) {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6 sm:pb-28 sm:pt-14">
      <h1 className="display text-[2.75rem] text-ink sm:text-6xl lg:text-[4.75rem]">
        <span className="rise block">Reading practice that learns </span>
        <span className="rise mt-1 block" style={{ ["--i" as string]: 1 }}>
          <span className="marker-full draw">from your mistakes.</span>
        </span>
      </h1>
      <div className="mt-8 grid items-start gap-10 sm:mt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-16">
        <div className="rise" style={{ ["--i" as string]: 2 }}>
          <p className="max-w-lg font-reading text-xl leading-relaxed text-ink sm:text-[1.375rem] sm:leading-relaxed">
            A 15-minute test finds your IELTS band. Then each day the coach picks the question type that costs you the
            most marks, teaches it from your own wrong answers and measures whether it worked.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
            <Link href="/signup" className={`${pill} bg-ink text-highlight hover:bg-black`}>
              Find your level
              <Arrow />
            </Link>
            <Link href="/signup?role=teacher" className={`${pill} border-2 border-ink text-ink hover:bg-surface-2`}>
              Set up a class
            </Link>
          </div>
          <p className="mt-6 max-w-md text-muted">
            Free. {passages} original passages, all 14 question types, Band 4 to 9, and a 15-minute vocabulary test.
          </p>
          <p className="mt-2 text-muted">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-accent">
              Sign in
            </Link>
          </p>
        </div>
        <div className="rise" style={{ ["--i" as string]: 3 }}>
          <EvidenceDemo />
        </div>
      </div>
    </section>
  );
}

function Day() {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:pb-24" aria-labelledby="how">
      <InView className="mb-10 border-t-2 border-ink pt-6 lg:mb-0">
        <h2 id="how" className="display max-w-3xl text-4xl text-ink sm:text-6xl">
          One button, about 20 minutes a day.
        </h2>
        <p className="mt-4 max-w-xl text-lg text-muted">You press start. The coach decides what is worth your time.</p>
      </InView>
      <DayStory />
    </section>
  );
}

function ForTeachers() {
  const points = [
    ["The answer key stays on the server", "Answers never reach the browser before a student submits, and the tutor stays closed during a class reading."],
    ["See the class as it reads", "Who is on which question, for how long, and who left the app, updated every few seconds."],
    ["Every student’s real weak points", "A heat map of question types per student, and groups of who needs what, from their own answers."],
  ];
  return (
    // Always ink, in both themes: the projector side of the classroom.
    <section className="border-y border-line bg-[#121417] text-[#f7f7f3]" aria-labelledby="teachers">
      <div className="mx-auto grid max-w-6xl gap-14 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-20">
        <div>
          <h2 id="teachers" className="display text-4xl sm:text-6xl">
            A class reading you can trust.
          </h2>
          <dl className="mt-10 space-y-7">
            {points.map(([t, d]) => (
              <div key={t}>
                <dt className="text-lg font-semibold">{t}</dt>
                <dd className="mt-1 max-w-md text-[#a6a79f]">{d}</dd>
              </div>
            ))}
          </dl>
          <Link href="/signup?role=teacher" className={`${pill} mt-10 bg-[#e9f542] text-[#121417] hover:bg-[#f4fb7a]`}>
            Create a teacher account
          </Link>
        </div>
        <LiveClass />
      </div>
    </section>
  );
}

function Research() {
  const items = [
    ["Retrieval and spaced review", "You answer before you see the solution, and words come back on a forgetting curve.", "Dunlosky et al., 2013"],
    ["Worked examples from your own errors", "A solved example built from a question you got wrong, not a generic one.", "Sweller & Cooper, 1985"],
    ["Self-explanation", "After a wrong answer you can explain it in your own words before the tutor helps.", "Chi et al., 1994"],
    ["Desirable difficulty", "Practice stays at 70–85% success: easy feels good but teaches little.", "Bjork, 1994; Ericsson et al., 1993"],
  ];
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28" aria-labelledby="research">
      <h2 id="research" className="display max-w-3xl text-4xl text-ink sm:text-6xl">
        Built on what learning research shows works.
      </h2>
      <InView className="mt-12 border-t-2 border-ink">
        <dl>
          {items.map(([t, d, ref]) => (
            <div key={t} className="grid gap-x-10 gap-y-1 border-b border-line py-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_12rem] lg:items-baseline">
              <dt className="text-xl font-semibold text-ink">
                <span className="marker draw">{t}</span>
              </dt>
              <dd className="font-reading text-lg leading-relaxed text-ink">{d}</dd>
              <dd className="text-sm text-muted">{ref}</dd>
            </div>
          ))}
        </dl>
      </InView>
    </section>
  );
}

function FinalCta() {
  return (
    <InView>
      <section className="relative isolate text-[#121417]" aria-labelledby="start">
        <div aria-hidden className="fill-in absolute inset-0 -z-10 bg-highlight" />
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-10 px-4 py-20 sm:px-6 sm:py-28 lg:flex-row lg:items-end">
          <h2 id="start" className="display max-w-2xl text-5xl sm:text-7xl">
            Find your band in 15 minutes.
          </h2>
          <Link href="/signup" className={`${pill} shrink-0 bg-[#121417] text-[#e9f542] hover:bg-black`}>
            Find your level
            <Arrow />
          </Link>
        </div>
      </section>
    </InView>
  );
}
