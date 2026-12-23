import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <h1 className="display text-5xl text-ink sm:text-7xl">
        This page is <span className="marker-full draw">not given.</span>
      </h1>
      <p className="mt-8 max-w-xl border-t-2 border-ink pt-6 font-reading text-xl leading-relaxed text-ink">
        The address is wrong, or the page belongs to someone else&apos;s account.
      </p>
      <Link href="/" className="mt-6 inline-flex h-14 items-center rounded-full bg-ink px-7 font-semibold text-highlight hover:bg-black">
        Go to the home page
      </Link>
    </div>
  );
}
