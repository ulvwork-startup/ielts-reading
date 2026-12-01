import { and, desc, eq } from "drizzle-orm";
import { describeCorrectAnswer, gradePassage } from "../lib/practice/grading";
import { mulberry32 } from "../lib/lessons/progress";
import { toPublicGroup, type PublicQuestionGroup } from "../lib/practice/public";
import {
  buildScanDrill,
  buildSkimDrill,
  comprehensionNumbers,
  comprehensionOk,
  countsAsReading,
  COMPREHENSION_ITEMS,
  MAX_ROUNDS,
  passageWords,
  wpmOf,
} from "../lib/speed/speed";
import type { Responses } from "../lib/practice/types";
import type { Db } from "./client";
import { getPassageBySlug } from "./content";
import { bumpSkill, itemFor } from "./items";
import { getLevel } from "./progress";
import { passages, questionGroups, questions, speedRecords, users } from "./schema";

/** Reading speed (WPM + comprehension), repeated reading, skimming and scanning (feature 15). */

const near = (band: number, level: number | null, width = 0.5) => level === null || Math.abs(band - Math.min(level, 8.5)) <= width;

async function ensureUser(db: Db, userId: string) {
  await db.insert(users).values({ id: userId, displayName: "Learner" }).onConflictDoNothing();
}

// ---------- Timed reading ----------

export type ReadingMaterial = {
  slug: string;
  title: string;
  band: number;
  words: number;
  paragraphs: { label: string; text: string }[];
  seed: number;
  /** Only the comprehension questions, without answers. */
  questions: PublicQuestionGroup[];
};

/** A passage at the learner's level that has enough recall questions for the comprehension check. */
export async function readingMaterial(db: Db, userId: string, seed = Math.floor(Math.random() * 2 ** 31)): Promise<ReadingMaterial | null> {
  const level = await getLevel(db, userId);
  const rows = await db.select({ slug: passages.slug, band: passages.difficulty }).from(passages).where(and(eq(passages.status, "approved"), eq(passages.track, "academic")));
  const rand = mulberry32(seed);
  const ordered = [...rows].sort(() => rand() - 0.5).sort((a, b) => Number(!near(a.band, level)) - Number(!near(b.band, level)));
  for (const r of ordered) {
    const p = await getPassageBySlug(db, r.slug);
    if (!p) continue;
    const numbers = comprehensionNumbers(p, seed);
    if (numbers.length < 3) continue;
    const groups = p.questionGroups
      .map((g) => ({ ...g, items: g.items.filter((i) => numbers.includes(i.number)) }))
      .filter((g) => g.items.length > 0)
      .map((g) => toPublicGroup(g as typeof p.questionGroups[number]));
    return { slug: p.slug, title: p.title, band: p.difficulty, words: passageWords(p), paragraphs: p.paragraphs, seed, questions: groups };
  }
  return null;
}

export type ReadingResult = {
  rounds: { round: number; ms: number; wpm: number; counted: boolean }[];
  correct: number;
  total: number;
  /** Comprehension reached the threshold. */
  understood: boolean;
  /** The first read counts towards the learner's speed. */
  counted: boolean;
  tooFast: boolean;
  feedback: { number: number; correct: boolean; correctAnswer: string }[];
};

/**
 * Stores a timed reading (one round) or a repeated reading (up to 3 rounds of the same text),
 * graded by the comprehension questions asked afterwards. The questions are recomputed from the seed.
 */
export async function recordReading(
  db: Db,
  userId: string,
  input: { slug: string; seed: number; kind: "wpm" | "repeated"; roundsMs: number[]; responses: Responses },
): Promise<ReadingResult> {
  const p = await getPassageBySlug(db, input.slug);
  if (!p) throw new Error("Unknown passage");
  if (input.roundsMs.length < 1 || input.roundsMs.length > (input.kind === "wpm" ? 1 : MAX_ROUNDS)) throw new Error("Invalid rounds");
  const numbers = comprehensionNumbers(p, input.seed);
  const graded = gradePassage(p, input.responses).results.filter((r) => numbers.includes(r.number));
  const correct = graded.filter((r) => r.correct).length;
  const total = Math.min(graded.length, COMPREHENSION_ITEMS);
  const words = passageWords(p);
  await ensureUser(db, userId);
  const rounds = input.roundsMs.map((ms, i) => {
    const wpm = wpmOf(words, ms);
    return { round: i + 1, ms: Math.round(ms), wpm, counted: countsAsReading(correct, total, wpm) };
  });
  for (const r of rounds)
    await db.insert(speedRecords).values({ userId, passageId: p.id, kind: input.kind, round: r.round, words, ms: r.ms, wpm: r.wpm, correct, total, counted: r.counted });
  const understood = comprehensionOk(correct, total);
  return {
    rounds,
    correct,
    total,
    understood,
    counted: rounds[0].counted,
    tooFast: understood && !rounds[0].counted,
    feedback: graded.map((r) => ({ number: r.number, correct: r.correct, correctAnswer: describeCorrectAnswer(r.group, r.item) })),
  };
}

export type SpeedHistory = {
  readings: { wpm: number; counted: boolean; kind: string; round: number; correct: number; total: number; createdAt: Date }[];
  /** Average of the last 5 counted first reads. */
  currentWpm: number | null;
  skim: { done: number; correct: number };
  scan: { done: number; correct: number; avgMs: number | null };
};

export async function speedHistory(db: Db, userId: string): Promise<SpeedHistory> {
  const rows = await db.select().from(speedRecords).where(eq(speedRecords.userId, userId)).orderBy(desc(speedRecords.id));
  const reads = rows.filter((r) => r.kind === "wpm" || r.kind === "repeated");
  const firsts = reads.filter((r) => r.counted && r.round === 1).slice(0, 5);
  const skim = rows.filter((r) => r.kind === "skim");
  const scan = rows.filter((r) => r.kind === "scan");
  const scanOk = scan.filter((r) => r.correct > 0);
  return {
    readings: reads.slice(0, 12).map((r) => ({ wpm: r.wpm ?? 0, counted: r.counted, kind: r.kind, round: r.round, correct: r.correct, total: r.total, createdAt: r.createdAt })),
    currentWpm: firsts.length ? Math.round(firsts.reduce((n, r) => n + (r.wpm ?? 0), 0) / firsts.length) : null,
    skim: { done: skim.length, correct: skim.filter((r) => r.correct > 0).length },
    scan: { done: scan.length, correct: scanOk.length, avgMs: scanOk.length ? Math.round(scanOk.reduce((n, r) => n + r.ms, 0) / scanOk.length) : null },
  };
}

// ---------- Skimming and scanning drills ----------

async function itemRows(db: Db) {
  return db
    .select({ questionId: questions.id, slug: passages.slug, band: passages.difficulty, type: questionGroups.type })
    .from(questions)
    .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
    .innerJoin(passages, eq(questionGroups.passageId, passages.id))
    .where(and(eq(passages.status, "approved"), eq(passages.track, "academic")));
}

export type SkimPublic = { questionId: number; seed: number; title: string; paragraph: string; text: string; options: string[]; seconds: number };

export async function skimRound(db: Db, userId: string, opts: { size?: number; seed?: number } = {}): Promise<SkimPublic[]> {
  const size = opts.size ?? 5;
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const level = await getLevel(db, userId);
  const rand = mulberry32(seed);
  const rows = (await itemRows(db)).filter((r) => r.type === "matching_headings");
  const ordered = [...rows].sort(() => rand() - 0.5).sort((a, b) => Number(!near(a.band, level, 1)) - Number(!near(b.band, level, 1)));
  const out: SkimPublic[] = [];
  const used = new Set<string>();
  for (const r of ordered) {
    if (out.length >= size) break;
    if (used.has(r.slug)) continue;
    const found = await itemFor(db, r.questionId);
    const drillSeed = Math.floor(rand() * 2 ** 31);
    const d = found && buildSkimDrill(found.passage, found.group, found.item, drillSeed);
    if (!d) continue;
    used.add(r.slug);
    out.push({ questionId: r.questionId, seed: drillSeed, title: found.passage.title, paragraph: d.paragraph, text: d.text, options: d.options, seconds: d.seconds });
  }
  return out;
}

export async function checkSkim(db: Db, userId: string, input: { questionId: number; seed: number; choice: number; ms: number }) {
  const found = await itemFor(db, input.questionId);
  const d = found && buildSkimDrill(found.passage, found.group, found.item, input.seed);
  if (!found || !d) throw new Error("Drill not found");
  if (!Number.isInteger(input.choice) || input.choice < -1 || input.choice >= d.options.length) throw new Error("Invalid choice");
  const correct = input.choice === d.correct; // -1 = time ran out
  await ensureUser(db, userId);
  await db.insert(speedRecords).values({ userId, passageId: found.passage.id, kind: "skim", words: passageWords({ paragraphs: [{ label: "A", text: d.text }] }), ms: Math.round(input.ms), correct: correct ? 1 : 0, total: 1 });
  await bumpSkill(db, userId, "skill:skimming", correct ? 1 : 0);
  return { correct, correctIndex: d.correct };
}

export type ScanPublic = { questionId: number; title: string; paragraphs: { label: string; text: string }[]; prompt: string };

export async function scanRound(db: Db, userId: string, opts: { size?: number; seed?: number } = {}): Promise<ScanPublic[]> {
  const size = opts.size ?? 5;
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const level = await getLevel(db, userId);
  const rand = mulberry32(seed);
  const rows = await itemRows(db);
  const ordered = [...rows].sort(() => rand() - 0.5).sort((a, b) => Number(!near(a.band, level)) - Number(!near(b.band, level)));
  const out: ScanPublic[] = [];
  const used = new Set<string>();
  for (const r of ordered) {
    if (out.length >= size) break;
    if (used.has(r.slug)) continue;
    const found = await itemFor(db, r.questionId);
    const d = found && buildScanDrill(found.group, found.item);
    if (!found || !d) continue;
    used.add(r.slug);
    out.push({ questionId: r.questionId, title: found.passage.title, paragraphs: found.passage.paragraphs, prompt: d.prompt });
  }
  return out;
}

export async function checkScan(db: Db, userId: string, input: { questionId: number; paragraph: string; ms: number }) {
  const found = await itemFor(db, input.questionId);
  const d = found && buildScanDrill(found.group, found.item);
  if (!found || !d) throw new Error("Drill not found");
  const correct = input.paragraph === d.correctParagraph;
  await ensureUser(db, userId);
  await db.insert(speedRecords).values({ userId, passageId: found.passage.id, kind: "scan", ms: Math.round(input.ms), correct: correct ? 1 : 0, total: 1 });
  await bumpSkill(db, userId, "skill:scanning", correct ? 1 : 0);
  return { correct, correctParagraph: d.correctParagraph };
}
