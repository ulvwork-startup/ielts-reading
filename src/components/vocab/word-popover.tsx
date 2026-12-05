"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { addWordAction, lookupWordAction } from "@/app/words/actions";
import type { WordLookup } from "@/db/vocab";

/** x = centre of the word, top/bottom = its edges, in viewport pixels. */
export type WordTarget = { slug: string; paragraph: string; offset: number; x: number; top: number; bottom: number };

const GAP = 8;
const HALF_WIDTH = 168;

/**
 * Tap-a-word (feature 6): dictionary entry for the tapped word, the sentence it is in,
 * and one tap to add it to the review deck.
 */
export function WordPopover({ target, onClose }: { target: WordTarget; onClose: () => void }) {
  const [data, setData] = useState<WordLookup | null | "loading">("loading");
  const [added, setAdded] = useState<"no" | "added" | "already">("no");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { slug, paragraph, offset } = target;

  useEffect(() => {
    let live = true;
    lookupWordAction({ slug, paragraph, offset }).then(
      (r) => {
        if (!live) return;
        setData(r);
        if (r?.inDeck) setAdded("already");
      },
      () => live && setData(null),
    );
    return () => {
      live = false;
    };
  }, [slug, paragraph, offset]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: MouseEvent) => {
      if (e.target instanceof Element && (e.target.closest("[data-word-popover]") || e.target.closest("[data-w]"))) return;
      onClose();
    };
    // Scroll events arrive a frame late: one from the scroll that brought the word into view can land just
    // after the tap. Ignore those for a moment so the card does not close as it opens.
    const openedAt = performance.now();
    const onScroll = (e: Event) => {
      if (performance.now() - openedAt < 250) return;
      if (e.target instanceof Element && e.target.closest("[data-word-popover]")) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [onClose]);

  const add = () =>
    startTransition(async () => {
      setError(null);
      try {
        const r = await addWordAction({ slug, paragraph, offset });
        setAdded(r.added ? "added" : "already");
        window.dispatchEvent(new CustomEvent("vocab:due", { detail: r.dueCount }));
      } catch {
        setError("Could not add this word.");
      }
    });

  // Keep the whole card on screen: below the word if it fits, else above it, else pinned inside the window.
  const cardRef = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(target.bottom + GAP);
  useLayoutEffect(() => {
    const h = cardRef.current?.offsetHeight ?? 0;
    const vh = window.innerHeight;
    const next =
      target.bottom + GAP + h <= vh - GAP
        ? target.bottom + GAP
        : target.top - GAP - h >= GAP
          ? target.top - GAP - h
          : Math.max(GAP, vh - h - GAP);
    // Measuring needs the rendered card, so the position is set after layout (before paint).
    setTop(next);
  }, [data, added, target.top, target.bottom]);
  const left = Math.min(Math.max(target.x, HALF_WIDTH + GAP), window.innerWidth - HALF_WIDTH - GAP);

  // Rendered into <body>: the reader is sticky (its own stacking context), which would trap the card under the page header.
  return createPortal(
    <div
      ref={cardRef}
      data-word-popover
      role="dialog"
      aria-label="Dictionary"
      data-testid="word-popover"
      className="fixed z-[60] max-h-[calc(100vh-1rem)] w-80 -translate-x-1/2 overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:p-5 font-sans text-sm shadow-xl"
      style={{ left, top }}
    >
      {data === "loading" ? (
        <p className="text-muted">Looking up…</p>
      ) : !data || data.entries.length === 0 ? (
        <div>
          <p className="font-semibold text-ink">{data?.surface ?? "This word"}</p>
          <p className="mt-1 text-muted">Not in the dictionary (names and rare technical words usually are not). Use the sentence to guess its meaning.</p>
        </div>
      ) : (
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-lg font-semibold text-ink" data-testid="word-lemma">
              {data.entries[0].lemma}
            </p>
            {data.entries[0].ipa && <span className="font-mono text-xs text-muted">/{data.entries[0].ipa}/</span>}
          </div>
          {data.surface.toLowerCase() !== data.entries[0].lemma && (
            <p className="text-xs text-muted">
              You tapped <span className="italic">{data.surface}</span>
            </p>
          )}
          <ol className="mt-2 max-h-48 space-y-2 overflow-y-auto pr-1" data-testid="word-senses">
            {data.entries.flatMap((e, ei) =>
              e.senses.slice(0, ei === 0 ? 4 : 1).map((s, i) => (
                <li key={`${e.lemma}-${i}`}>
                  <span className="mr-1 text-xs italic text-accent" data-testid="word-pos">
                    {s.posLabel}
                  </span>
                  {ei > 0 && <span className="mr-1 text-xs text-muted">({e.lemma})</span>}
                  <span className="text-ink">{s.definition}</span>
                  {s.example && <span className="block text-xs text-muted">“{s.example}”</span>}
                </li>
              )),
            )}
          </ol>
          <div className="mt-3 rounded-lg bg-surface-2 p-2 text-xs text-ink" data-testid="word-sentence">
            <span className="mb-0.5 block text-xs font-medium text-muted">In this passage</span>
            <SentenceWithWord sentence={data.sentence} word={data.surface} />
          </div>
          <div className="mt-3 flex items-center gap-2">
            {added === "no" ? (
              <button
                type="button"
                onClick={add}
                disabled={pending}
                className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-surface hover:bg-accent-strong disabled:opacity-60"
              >
                {pending ? "Adding…" : "Add to review deck"}
              </button>
            ) : (
              <span className="text-sm text-success" data-testid="word-added">
                {added === "added" ? "✓ Added to your deck" : "✓ Already in your deck"}
              </span>
            )}
            {error && <span className="text-xs text-danger">{error}</span>}
          </div>
          <p className="mt-2 text-xs text-muted">Definitions: Open English WordNet (CC BY 4.0)</p>
        </div>
      )}
    </div>,
    document.body,
  );
}

/** The context sentence with the word in bold. */
export function SentenceWithWord({ sentence, word }: { sentence: string; word: string }) {
  const i = sentence.search(new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`));
  if (i === -1) return <>{sentence}</>;
  return (
    <>
      {sentence.slice(0, i)}
      <strong className="font-semibold text-accent-strong">{sentence.slice(i, i + word.length)}</strong>
      {sentence.slice(i + word.length)}
    </>
  );
}
