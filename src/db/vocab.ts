import { and, asc, count, eq, lte } from "drizzle-orm";
import { lookupWord, primaryDefinition, type LookupResult } from "../lib/vocab/dictionary";
import { GRADES, newCard, previewIntervals, reviewCard, type Grade } from "../lib/vocab/srs";
import { normalizeWord, sentenceAt, wordSpans } from "../lib/vocab/words";
import type { Db } from "./client";
import { getReadablePassage } from "./uploads";
import { passages, users, vocabCards, vocabReviews } from "./schema";

/**
 * Vocabulary deck (features 5, 6): words tapped while reading become FSRS cards that are always
 * reviewed inside the sentence they came from.
 */

export type WordLookup = LookupResult & { surface: string; sentence: string; inDeck: boolean };

/**
 * Looks up a word the learner tapped in a passage. The sentence is cut from the stored passage on
 * the server (paragraph + offset), so the context is exactly the text the learner was reading.
 */
export async function lookupInPassage(
  db: Db,
  userId: string,
  input: { slug: string; paragraph: string; offset: number },
): Promise<WordLookup | null> {
  const passage = await getReadablePassage(db, input.slug, userId);
  const text = passage?.paragraphs.find((p) => p.label === input.paragraph)?.text;
  if (!text) return null;
  const spans = wordSpans(text);
  const i = spans.findIndex((s) => input.offset >= s.start && input.offset < s.end);
  if (i === -1) return null;
  const span = spans[i];
  // Neighbours only count inside the same clause (no punctuation in between).
  const gap = (a: number, b: number) => text.slice(a, b).trim() === "";
  const prev = i > 0 && gap(spans[i - 1].end, span.start) ? spans[i - 1].word : undefined;
  const next = i < spans.length - 1 && gap(span.end, spans[i + 1].start) ? spans[i + 1].word : undefined;
  const result = lookupWord(span.word, { prev, next });
  const lemma = result.entries[0]?.lemma ?? normalizeWord(span.word);
  const [existing] = await db
    .select({ id: vocabCards.id })
    .from(vocabCards)
    .where(and(eq(vocabCards.userId, userId), eq(vocabCards.word, lemma)));
  return { ...result, surface: span.word, sentence: sentenceAt(text, span.start), inDeck: !!existing };
}

export type AddResult = { added: boolean; word: string; dueCount: number };

/** Adds the tapped word to the learner's deck (once per lemma; a new sentence never replaces the first one). */
export async function addToDeck(db: Db, userId: string, input: { slug: string; paragraph: string; offset: number }, now = new Date()): Promise<AddResult> {
  const found = await lookupInPassage(db, userId, input);
  if (!found) throw new Error("Word not found in this passage");
  const primary = primaryDefinition(found);
  if (!primary) throw new Error("No dictionary entry for this word");
  const passage = await db.select({ id: passages.id }).from(passages).where(eq(passages.slug, input.slug));
  await db.insert(users).values({ id: userId, displayName: "Learner" }).onConflictDoNothing();
  const { card, due } = await newCard(now);
  const inserted = await db
    .insert(vocabCards)
    .values({
      userId,
      word: primary.lemma,
      surface: found.surface,
      pos: primary.pos,
      definition: primary.definition,
      context: found.sentence,
      passageId: passage[0]?.id ?? null,
      due,
      fsrs: card,
      createdAt: now,
    })
    .onConflictDoNothing()
    .returning({ id: vocabCards.id });
  return { added: inserted.length > 0, word: primary.lemma, dueCount: await dueCount(db, userId, now) };
}

export async function dueCount(db: Db, userId: string, now = new Date()): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(vocabCards)
    .where(and(eq(vocabCards.userId, userId), lte(vocabCards.due, now)));
  return row?.n ?? 0;
}

/** What the learner sees BEFORE recalling: the word in its sentence, never the definition. */
export type ReviewPrompt = { id: number; word: string; surface: string; sentence: string; passageTitle: string | null };

export async function dueCards(db: Db, userId: string, now = new Date(), limit = 20): Promise<ReviewPrompt[]> {
  const rows = await db
    .select({ id: vocabCards.id, word: vocabCards.word, surface: vocabCards.surface, context: vocabCards.context, title: passages.title })
    .from(vocabCards)
    .leftJoin(passages, eq(vocabCards.passageId, passages.id))
    .where(and(eq(vocabCards.userId, userId), lte(vocabCards.due, now)))
    .orderBy(asc(vocabCards.due), asc(vocabCards.id))
    .limit(limit);
  return rows.map((r) => ({ id: r.id, word: r.word, surface: r.surface ?? r.word, sentence: r.context ?? "", passageTitle: r.title }));
}

/** The answer side, fetched only when the learner asks to see it (after trying to recall). */
export type ReviewAnswer = { id: number; word: string; definition: string; pos: string | null; senses: LookupResult["entries"]; intervals: Record<Grade, number> };

async function ownCard(db: Db, userId: string, id: number) {
  const [card] = await db.select().from(vocabCards).where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId)));
  if (!card) throw new Error("Card not found");
  return card;
}

export async function revealCard(db: Db, userId: string, id: number, now = new Date()): Promise<ReviewAnswer> {
  const card = await ownCard(db, userId, id);
  return {
    id,
    word: card.word,
    definition: card.definition ?? "",
    pos: card.pos,
    senses: lookupWord(card.word).entries.slice(0, 1),
    intervals: await previewIntervals(card.fsrs, now),
  };
}

export async function gradeCard(db: Db, userId: string, id: number, grade: Grade, now = new Date()): Promise<{ due: Date; dueCount: number }> {
  if (!GRADES.includes(grade)) throw new Error("Invalid grade");
  const card = await ownCard(db, userId, id);
  const next = await reviewCard(card.fsrs, grade, now);
  await db.transaction(async (tx) => {
    await tx.update(vocabCards).set({ fsrs: next.card, due: next.due }).where(eq(vocabCards.id, id));
    await tx.insert(vocabReviews).values({ cardId: id, rating: grade, reviewedAt: now, revlog: next.revlog });
  });
  return { due: next.due, dueCount: await dueCount(db, userId, now) };
}

export type DeckEntry = { id: number; word: string; surface: string | null; pos: string | null; definition: string | null; sentence: string | null; due: Date; reviews: number };

export async function listDeck(db: Db, userId: string): Promise<DeckEntry[]> {
  const rows = await db.select().from(vocabCards).where(eq(vocabCards.userId, userId)).orderBy(asc(vocabCards.due));
  return rows.map((r) => ({
    id: r.id,
    word: r.word,
    surface: r.surface,
    pos: r.pos,
    definition: r.definition,
    sentence: r.context,
    due: r.due,
    reviews: Number((r.fsrs as { reps?: number }).reps ?? 0),
  }));
}
