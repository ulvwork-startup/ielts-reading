"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Evidence, Paragraph } from "@/lib/content/schema";
import { findQuote, segmentText, trimRange, type MarkRange, type UserHighlight } from "@/lib/practice/highlights";
import { wordSpans } from "@/lib/vocab/words";
import { WordPopover, type WordTarget } from "@/components/vocab/word-popover";

type Toolbar =
  | { kind: "selection"; paragraph: string; start: number; end: number; x: number; y: number; noting: boolean }
  | { kind: "existing"; id: string; x: number; y: number };

const storageKey = (slug: string) => `ielts:highlights:${slug}`;

function loadHighlights(slug: string): UserHighlight[] {
  try {
    const raw = localStorage.getItem(storageKey(slug));
    return raw ? (JSON.parse(raw) as UserHighlight[]) : [];
  } catch {
    return [];
  }
}

function saveHighlights(slug: string, highlights: UserHighlight[]) {
  try {
    localStorage.setItem(storageKey(slug), JSON.stringify(highlights));
  } catch {
    /* storage unavailable: highlights last for this visit only */
  }
}

/** Character offset of (node, offset) inside container's text. */
function offsetWithin(container: Element, node: Node, offset: number): number {
  const range = document.createRange();
  range.setStart(container, 0);
  range.setEnd(node, offset);
  return range.toString().length;
}

export function PassageReader({
  slug,
  title,
  meta,
  paragraphs,
  activeEvidence,
  wordLookup = true,
}: {
  slug: string;
  title: string;
  meta: React.ReactNode;
  paragraphs: Paragraph[];
  /** Evidence to highlight after submitting (for the question the learner is looking at). */
  activeEvidence: { number: number; evidence: Evidence[] } | null;
  /** Tap a word for its meaning (feature 6). Off in the placement test. */
  wordLookup?: boolean;
}) {
  const [highlights, setHighlights] = useState<UserHighlight[]>([]);
  const [toolbar, setToolbar] = useState<Toolbar | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [showNotes, setShowNotes] = useState(false);
  const [wordTarget, setWordTarget] = useState<WordTarget | null>(null);
  const closeWord = useCallback(() => setWordTarget(null), []);

  // A click on a word (not the end of a drag-selection) opens the dictionary.
  const handleWordClick = (e: React.MouseEvent) => {
    if (!wordLookup) return;
    const el = (e.target as Element).closest("[data-w]");
    if (!el || el.closest("mark[data-hl-id]")) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    const paragraph = el.closest("[data-paragraph-text]")?.getAttribute("data-paragraph-text");
    if (!paragraph) return;
    const r = el.getBoundingClientRect();
    setToolbar(null);
    setWordTarget({ slug, paragraph, offset: Number(el.getAttribute("data-w")), x: r.left + r.width / 2, top: r.top, bottom: r.bottom });
  };

  /** Plain text split into word spans that carry their offset in the paragraph. */
  const withWords = (text: string, base: number): React.ReactNode => {
    if (!wordLookup) return text;
    const out: React.ReactNode[] = [];
    let last = 0;
    for (const w of wordSpans(text)) {
      if (w.start > last) out.push(text.slice(last, w.start));
      out.push(
        <span key={w.start} data-w={base + w.start} className="cursor-pointer rounded-sm hover:bg-accent-soft">
          {w.word}
        </span>,
      );
      last = w.end;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  };
  const articleRef = useRef<HTMLElement>(null);
  const loaded = useRef(false);

  // Load saved highlights after mount (localStorage is browser-only).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    setHighlights(loadHighlights(slug));
    loaded.current = true;
  }, [slug]);

  useEffect(() => {
    if (loaded.current) saveHighlights(slug, highlights);
  }, [slug, highlights]);

  // Scroll the evidence into view when the learner asks to see it.
  // Keyed by question, not by object: the parent re-renders every second, and that must not scroll again.
  const evidenceKey = activeEvidence?.evidence.length ? activeEvidence.number : null;
  useEffect(() => {
    if (evidenceKey === null) return;
    const el = articleRef.current?.querySelector("[data-evidence='true']");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [evidenceKey]);

  const evidenceByParagraph = useMemo(() => {
    const map = new Map<string, MarkRange[]>();
    for (const ev of activeEvidence?.evidence ?? []) {
      const text = paragraphs.find((p) => p.label === ev.paragraph)?.text;
      const found = text ? findQuote(text, ev.quote) : null;
      if (!found) continue;
      map.set(ev.paragraph, [...(map.get(ev.paragraph) ?? []), { ...found, kind: "evidence" }]);
    }
    return map;
  }, [activeEvidence, paragraphs]);

  const handleMouseUp = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const startEl = (range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement)?.closest(
      "[data-paragraph-text]",
    );
    const endEl = (range.endContainer instanceof Element ? range.endContainer : range.endContainer.parentElement)?.closest(
      "[data-paragraph-text]",
    );
    // Highlights stay inside one paragraph.
    if (!startEl || startEl !== endEl) return;
    const label = startEl.getAttribute("data-paragraph-text")!;
    const text = paragraphs.find((p) => p.label === label)?.text ?? "";
    const trimmed = trimRange(
      text,
      offsetWithin(startEl, range.startContainer, range.startOffset),
      offsetWithin(startEl, range.endContainer, range.endOffset),
    );
    if (!trimmed) return;
    const rect = range.getBoundingClientRect();
    setNoteDraft("");
    setToolbar({ kind: "selection", paragraph: label, ...trimmed, x: rect.left + rect.width / 2, y: rect.top, noting: false });
  }, [paragraphs]);

  const addHighlight = (note: string) => {
    if (toolbar?.kind !== "selection") return;
    const h: UserHighlight = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      paragraph: toolbar.paragraph,
      start: toolbar.start,
      end: toolbar.end,
      note: note.trim(),
    };
    setHighlights((hs) => [...hs, h]);
    setToolbar(null);
    window.getSelection()?.removeAllRanges();
  };

  const removeHighlight = (id: string) => {
    setHighlights((hs) => hs.filter((h) => h.id !== id));
    setToolbar(null);
  };

  // Close the toolbar on scroll or outside click.
  useEffect(() => {
    if (!toolbar) return;
    const close = (e: Event) => {
      if (e.target instanceof Element && e.target.closest("[data-reader-toolbar]")) return;
      if (e.type === "mousedown") setToolbar(null);
    };
    const onScroll = () => setToolbar(null);
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [toolbar]);

  const existing = toolbar?.kind === "existing" ? highlights.find((h) => h.id === toolbar.id) : null;
  const withNotes = highlights.filter((h) => h.note);
  const quoteOf = (h: UserHighlight) => paragraphs.find((p) => p.label === h.paragraph)?.text.slice(h.start, h.end) ?? "";

  return (
    <article
      ref={articleRef}
      className="relative rounded-2xl border border-line bg-paper px-5 py-6 sm:px-8 sm:py-8 lg:sticky lg:top-36 lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto"
      onMouseUp={handleMouseUp}
      onClick={handleWordClick}
      onTouchEnd={handleMouseUp}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">{meta}</div>
        <button
          type="button"
          onClick={() => setShowNotes((s) => !s)}
          className="inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-muted hover:border-accent hover:text-accent"
          aria-expanded={showNotes}
        >
          Highlights & notes ({highlights.length})
        </button>
      </div>

      {showNotes && (
        <div className="mb-5 rounded-lg bg-surface-2 p-3 text-sm">
          {highlights.length === 0 ? (
            <p className="text-muted">Tap a word to see its meaning. Select several words to highlight them or add a note.</p>
          ) : (
            <ul className="space-y-2">
              {highlights.map((h) => (
                <li key={h.id} className="flex items-start justify-between gap-3">
                  <div>
                    <span className="mr-1 font-semibold text-accent">{h.paragraph}</span>
                    <mark className="rounded bg-highlight px-0.5 text-ink">{quoteOf(h)}</mark>
                    {h.note && <p className="mt-0.5 text-muted">{h.note}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeHighlight(h.id)}
                    className="shrink-0 text-xs text-muted hover:text-danger"
                    aria-label="Remove highlight"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          {withNotes.length > 0 && <p className="mt-2 text-xs text-muted">{withNotes.length} with notes</p>}
        </div>
      )}

      <h1 className="display font-reading text-4xl sm:text-5xl leading-tight text-ink">{title}</h1>

      <div className="prose-reading mt-6 space-y-6 text-ink">
        {paragraphs.map((p) => {
          const ranges: MarkRange[] = [
            ...highlights
              .filter((h) => h.paragraph === p.label)
              .map((h) => ({ start: h.start, end: h.end, kind: "user" as const, id: h.id })),
            ...(evidenceByParagraph.get(p.label) ?? []),
          ];
          return (
            <div key={p.label} className="relative pl-8" id={`paragraph-${p.label}`}>
              <span className="absolute left-0 top-1.5 select-none font-sans text-xs font-semibold text-accent">{p.label}</span>
              <p data-paragraph-text={p.label}>
                {segmentText(p.text, ranges).map((s) => {
                  let node: React.ReactNode = withWords(s.text, s.start);
                  if (s.evidence)
                    node = (
                      <mark data-evidence="true" className="evidence-mark text-ink">
                        {node}
                      </mark>
                    );
                  if (s.userIds.length > 0) {
                    const id = s.userIds[s.userIds.length - 1];
                    const note = highlights.find((h) => h.id === id)?.note;
                    node = (
                      <mark
                        data-hl-id={id}
                        title={note || "Highlight (click to remove)"}
                        className="cursor-pointer rounded-sm bg-highlight px-px text-ink"
                        onClick={(e) => {
                          const r = (e.target as Element).getBoundingClientRect();
                          setToolbar({ kind: "existing", id, x: r.left + r.width / 2, y: r.top });
                        }}
                      >
                        {node}
                        {note && <sup className="ml-0.5 font-sans text-xs text-accent">✎</sup>}
                      </mark>
                    );
                  }
                  return <span key={s.start}>{node}</span>;
                })}
              </p>
            </div>
          );
        })}
      </div>

      <JumpButton articleRef={articleRef} />

      {wordTarget && <WordPopover key={`${wordTarget.paragraph}-${wordTarget.offset}`} target={wordTarget} onClose={closeWord} />}

      {toolbar && (
        <div
          data-reader-toolbar
          role="toolbar"
          aria-label="Highlight tools"
          className="fixed z-50 -translate-x-1/2 -translate-y-full rounded-xl border border-line bg-surface p-1.5 font-sans text-sm shadow-lg"
          style={{ left: toolbar.x, top: toolbar.y - 8 }}
        >
          {toolbar.kind === "selection" && !toolbar.noting && (
            <div className="flex gap-1">
              <button type="button" className="rounded px-2 py-1 hover:bg-highlight" onClick={() => addHighlight("")}>
                Highlight
              </button>
              <button
                type="button"
                className="rounded px-2 py-1 hover:bg-surface-2"
                onClick={() => setToolbar({ ...toolbar, noting: true })}
              >
                Add note
              </button>
            </div>
          )}
          {toolbar.kind === "selection" && toolbar.noting && (
            <form
              className="flex gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                addHighlight(noteDraft);
              }}
            >
              <input
                autoFocus
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Your note"
                aria-label="Note"
                className="w-48 rounded border border-line bg-surface px-2 py-1 text-ink outline-none focus:border-accent"
              />
              <button type="submit" className="rounded bg-accent px-2 py-1 text-surface">
                Save
              </button>
            </form>
          )}
          {toolbar.kind === "existing" && existing && (
            <div className="flex max-w-xs items-center gap-2">
              {existing.note && <span className="px-1 text-muted">{existing.note}</span>}
              <button
                type="button"
                className="rounded px-2 py-1 text-danger hover:bg-surface-2"
                onClick={() => removeHighlight(existing.id)}
              >
                Remove
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

/**
 * Phone only: the passage and the questions sit one under the other, so a floating button jumps between them
 * ("Questions" while the passage is on screen, "Passage" once you have scrolled past it).
 */
function JumpButton({ articleRef }: { articleRef: React.RefObject<HTMLElement | null> }) {
  const [onPassage, setOnPassage] = useState(true);
  const [hasNext, setHasNext] = useState(false);
  useEffect(() => {
    const el = articleRef.current;
    if (!el) return;
    setHasNext(!!el.nextElementSibling);
    const io = new IntersectionObserver(([e]) => setOnPassage(e.isIntersecting), {
      // The header and session bar cover the top of the screen: a passage that only reaches there is behind you.
      rootMargin: "-200px 0px 0px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [articleRef]);
  if (!hasNext) return null;
  const go = () => {
    const el = articleRef.current;
    const target = onPassage ? el?.nextElementSibling : el;
    if (!target) return;
    const top = target.getBoundingClientRect().top + window.scrollY - 80;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
  };
  return (
    <button
      type="button"
      onClick={go}
      className="fixed left-1/2 z-30 flex h-11 -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-5 font-sans text-sm font-medium text-surface shadow-lg lg:hidden"
      style={{ bottom: "calc(80px + env(safe-area-inset-bottom))" }}
      data-testid="jump-button"
    >
      <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" className={`transition-transform duration-200 ${onPassage ? "" : "rotate-180"}`}>
        <path d="M8 3v10M4 9l4 4 4-4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {onPassage ? "Questions" : "Passage"}
    </button>
  );
}
