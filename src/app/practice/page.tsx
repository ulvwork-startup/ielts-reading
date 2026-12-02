import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Practice" };

const SECTIONS: { title: string; items: { href: string; label: string; text: string }[] }[] = [
  {
    title: "Learn and practise",
    items: [
      { href: "/lessons", label: "Lessons", text: "One lesson per question type: worked example, guided, then on your own." },
      { href: "/passages", label: "Passages", text: "Full passages with feedback that shows the evidence." },
      { href: "/practice/mixed", label: "Mixed practice", text: "Question types mixed, after the core lessons." },
      { href: "/mistakes", label: "My mistakes", text: "Answer your earlier mistakes again when they are due." },
    ],
  },
  {
    title: "Skills and speed",
    items: [
      { href: "/practice/paraphrase", label: "Paraphrase hunter", text: "Match question wording to the words in the text." },
      { href: "/practice/speed", label: "Speed", text: "Reading speed with comprehension, skimming and scanning." },
      { href: "/library", label: "Library", text: "Easy passages to read for pleasure, no questions." },
    ],
  },
  {
    title: "Exam",
    items: [
      { href: "/mock", label: "Mock test", text: "60 minutes, 3 passages, 40 questions, estimated band." },
      { href: "/placement", label: "Placement test", text: "Find or re-check your level (about 15 minutes)." },
    ],
  },
];

/** Everything outside the daily coached session, in one place. */
export default function PracticeHub() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="font-reading text-3xl font-semibold text-ink">Practice</h1>
      <p className="mt-1 text-muted">
        The daily session in <Link href="/today" className="text-accent hover:underline">Today</Link> picks what to work on for you. Use
        these when you want to choose yourself.
      </p>
      {SECTIONS.map((s) => (
        <section key={s.title} className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{s.title}</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {s.items.map((i) => (
              <li key={i.href}>
                <Link href={i.href} className="block h-full rounded-xl border border-line bg-surface p-4 transition hover:border-accent">
                  <span className="font-semibold text-ink">{i.label}</span>
                  <span className="mt-1 block text-sm text-muted">{i.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
