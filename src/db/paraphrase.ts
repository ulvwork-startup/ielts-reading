import { and, eq } from "drizzle-orm";
import { mulberry32 } from "../lib/lessons/progress";
import { buildDrill, PARAPHRASE_TYPES, toPublicDrill, type PublicDrill } from "../lib/vocab/paraphrase";
import { bankBand, inBank } from "./bank";
import type { Db } from "./client";
import { bumpSkill, itemFor } from "./items";
import { getLevel } from "./progress";
import { passages, questionGroups, questions } from "./schema";

/** Paraphrase hunter rounds (feature 7). Drills are rebuilt on the server to check answers. */

export type DrillRef = { questionId: number; seed: number };
export type RoundDrill = DrillRef & { title: string; band: number; drill: PublicDrill };

/**
 * A round of drills near the learner's level (any level before placement), at most one per passage,
 * in a random order that changes every round.
 */
export async function paraphraseRound(db: Db, userId: string, opts: { size?: number; seed?: number } = {}): Promise<RoundDrill[]> {
  const size = opts.size ?? 8;
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const level = await getLevel(db, userId);
  const rows = await db
    .select({ questionId: questions.id, slug: passages.slug, band: bankBand, type: questionGroups.type })
    .from(questions)
    .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
    .innerJoin(passages, eq(questionGroups.passageId, passages.id))
    .where(and(inBank, eq(passages.track, "academic")));
  const near = (band: number) => level === null || Math.abs(band - Math.min(level, 8.5)) <= 0.5;
  let pool = rows.filter((r) => PARAPHRASE_TYPES.includes(r.type) && near(r.band));
  if (pool.length < size * 2) pool = rows.filter((r) => PARAPHRASE_TYPES.includes(r.type));

  const rand = mulberry32(seed);
  const shuffled = [...pool].sort(() => rand() - 0.5);
  const out: RoundDrill[] = [];
  const usedSlugs = new Set<string>();
  for (const r of shuffled) {
    if (out.length >= size) break;
    if (usedSlugs.has(r.slug)) continue;
    const found = await itemFor(db, r.questionId);
    if (!found) continue;
    const drillSeed = Math.floor(rand() * 2 ** 31);
    const drill = buildDrill(found.passage, found.group, found.item, drillSeed);
    if (!drill) continue;
    usedSlugs.add(r.slug);
    out.push({ questionId: r.questionId, seed: drillSeed, title: found.passage.title, band: found.passage.difficulty, drill: toPublicDrill(drill) });
  }
  return out;
}

export type DrillCheck = {
  correct: boolean;
  correctIndex: number;
  /** Content words the question and the text share; everything else in the pair is paraphrased. */
  shared: string[];
  paragraph: string;
};

export async function checkDrill(db: Db, userId: string, input: DrillRef & { choice: number }): Promise<DrillCheck> {
  const found = await itemFor(db, input.questionId);
  const drill = found && buildDrill(found.passage, found.group, found.item, input.seed);
  if (!found || !drill) throw new Error("Drill not found");
  if (!Number.isInteger(input.choice) || input.choice < 0 || input.choice >= drill.candidates.length) throw new Error("Invalid choice");
  const correct = input.choice === drill.correct;

  // The drill trains the paraphrase sub-skill on the skill map.
  await bumpSkill(db, userId, "skill:paraphrase", correct ? 1 : 0);

  return { correct, correctIndex: drill.correct, shared: drill.shared, paragraph: found.item.evidence[0].paragraph };
}
