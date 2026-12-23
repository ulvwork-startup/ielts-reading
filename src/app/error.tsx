"use client";

/** Any page that fails while loading: say so inside the app frame and offer a way on. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24" role="alert">
      <h1 className="display text-4xl text-ink sm:text-6xl">This page did not load.</h1>
      <p className="mt-6 max-w-xl border-t-2 border-ink pt-6 font-reading text-xl leading-relaxed text-ink">
        Answers you already submitted are saved. Check your connection and load the page again.
      </p>
      <button type="button" onClick={reset} className="mt-6 inline-flex h-14 items-center rounded-full bg-ink px-7 font-semibold text-highlight hover:bg-black">
        Load again
      </button>
    </div>
  );
}
