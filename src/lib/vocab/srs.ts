import { DefaultScheduler } from "ts-fsrs";

/**
 * Spaced repetition for vocabulary cards (feature 5) with ts-fsrs (FSRS-7 defaults, no fuzz so
 * schedules are reproducible in tests). Cards are stored as JSON; dates come back as ISO strings.
 */
export { formatInterval, GRADE_LABELS, GRADES, type Grade } from "./grades";
import type { Grade } from "./grades";

let scheduler: Promise<Awaited<ReturnType<typeof DefaultScheduler>>> | null = null;
const getScheduler = () => (scheduler ??= DefaultScheduler({ enableFuzz: false, desiredRetention: 0.9 }));

export type StoredCard = Record<string, unknown>;

const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;
function revive(card: StoredCard) {
  return Object.fromEntries(Object.entries(card).map(([k, v]) => [k, typeof v === "string" && ISO.test(v) ? new Date(v) : v]));
}
const toStored = (x: object): StoredCard => JSON.parse(JSON.stringify(x));

export async function newCard(now: Date): Promise<{ card: StoredCard; due: Date }> {
  const s = await getScheduler();
  const card = s.newCard({ now });
  return { card: toStored(card), due: card.dueAt };
}

export async function reviewCard(stored: StoredCard, grade: Grade, now: Date) {
  const s = await getScheduler();
  const result = s.review({ card: revive(stored) as never, grade, now });
  return { card: toStored(result.card), revlog: toStored(result.revlog), due: result.card.dueAt as Date };
}

/** When the card would next be due for each grade (shown on the rating buttons). */
export async function previewIntervals(stored: StoredCard, now: Date): Promise<Record<Grade, number>> {
  const s = await getScheduler();
  const out = {} as Record<Grade, number>;
  for (const p of s.preview({ card: revive(stored) as never, now })) out[p.grade as Grade] = (p.card.dueAt as Date).getTime() - now.getTime();
  return out;
}

