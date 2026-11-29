/** A learner's highlight inside one paragraph (character offsets into the paragraph text). */
export type UserHighlight = {
  id: string;
  paragraph: string;
  start: number;
  end: number;
  note: string;
};

export type MarkRange = { start: number; end: number; kind: "user" | "evidence"; id?: string };

export type Segment = {
  text: string;
  start: number;
  end: number;
  userIds: string[];
  evidence: boolean;
};

/** Splits text into segments so overlapping highlights and evidence can be rendered as nested marks. */
export function segmentText(text: string, ranges: MarkRange[]): Segment[] {
  const valid = ranges
    .map((r) => ({ ...r, start: Math.max(0, r.start), end: Math.min(text.length, r.end) }))
    .filter((r) => r.end > r.start);
  const cuts = new Set<number>([0, text.length]);
  for (const r of valid) {
    cuts.add(r.start);
    cuts.add(r.end);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const segments: Segment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1];
    if (end <= start) continue;
    const covering = valid.filter((r) => r.start <= start && r.end >= end);
    segments.push({
      text: text.slice(start, end),
      start,
      end,
      userIds: covering.filter((r) => r.kind === "user" && r.id).map((r) => r.id!),
      evidence: covering.some((r) => r.kind === "evidence"),
    });
  }
  return segments;
}

/** Finds an evidence quote in a paragraph; null if absent. */
export function findQuote(text: string, quote: string): { start: number; end: number } | null {
  const start = text.indexOf(quote);
  return start === -1 ? null : { start, end: start + quote.length };
}

/** Trims whitespace off a selection range so highlights start and end on words. */
export function trimRange(text: string, start: number, end: number): { start: number; end: number } | null {
  let s = Math.max(0, Math.min(start, end));
  let e = Math.min(text.length, Math.max(start, end));
  while (s < e && /\s/.test(text[s])) s++;
  while (e > s && /\s/.test(text[e - 1])) e--;
  return e > s ? { start: s, end: e } : null;
}
