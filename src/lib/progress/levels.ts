import { QUESTION_TYPES, SKILLS, type QuestionType, type Skill } from "../content/schema";

/**
 * Mastery-based level path (feature 3, Bloom 1984): the learner practises at one band and moves up
 * only after showing mastery there. Levels follow the passage bands in the bank; mastering the top
 * level (8.5) completes the path at Band 9.
 */
export const LEVELS = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5] as const;
export const TOP_LEVEL = 9;

/** Recent marks considered for mastery, and the minimum needed before a level can be passed. */
export const MASTERY_WINDOW = 20;
export const MIN_MARKS = 12;

/**
 * Accuracy needed to pass a level: 80% below Band 7, 85% from Band 7 up, because
 * high bands need near-perfect accuracy on the real test (about 30/40 for 7.0, 37/40 for 8.5).
 */
export const masteryThreshold = (level: number) => (level >= 7 ? 0.85 : 0.8);

/**
 * The path level a placement result starts on: the band, kept within the levels the bank has.
 * Never the top: Band 9 is reached only by mastering the last level, not by a placement estimate.
 */
export function startingLevel(band: number): number {
  if (band <= LEVELS[0]) return LEVELS[0];
  if (band >= LEVELS[LEVELS.length - 1]) return LEVELS[LEVELS.length - 1];
  const fit = [...LEVELS].reverse().find((l) => l <= band);
  return fit ?? LEVELS[0];
}

export function nextLevel(level: number): number {
  const i = LEVELS.indexOf(level as (typeof LEVELS)[number]);
  if (i === -1 || i === LEVELS.length - 1) return TOP_LEVEL;
  return LEVELS[i + 1];
}

/** One scored answer on a passage of some band, newest last. */
export type LevelMark = { band: number; awarded: number; marks: number };

export type LevelStatus = {
  level: number;
  threshold: number;
  /** Marks counted (recent window at this level) and how many were earned. */
  counted: number;
  earned: number;
  accuracy: number | null;
  needMore: number;
  mastered: boolean;
};

/** Mastery at a level from the learner's most recent answers on passages of that band. */
export function levelStatus(level: number, history: LevelMark[]): LevelStatus {
  const threshold = masteryThreshold(level);
  const atLevel = history.filter((h) => h.band === level);
  // Walk back from the newest answer until the window is full.
  let counted = 0;
  let earned = 0;
  for (let i = atLevel.length - 1; i >= 0 && counted < MASTERY_WINDOW; i--) {
    counted += atLevel[i].marks;
    earned += atLevel[i].awarded;
  }
  const accuracy = counted > 0 ? earned / counted : null;
  return {
    level,
    threshold,
    counted,
    earned,
    accuracy,
    needMore: Math.max(0, MIN_MARKS - counted),
    mastered: level < TOP_LEVEL && counted >= MIN_MARKS && accuracy !== null && accuracy >= threshold,
  };
}

/**
 * Moves up one level when the current one is mastered (forward only; the top level is final).
 * One step at a time: the history should hold only answers given since the level started,
 * so every level is mastered on the path itself, never by older answers.
 */
export function advanceLevel(level: number, history: LevelMark[]): number {
  return level < TOP_LEVEL && levelStatus(level, history).mastered ? nextLevel(level) : level;
}

// ---------- Skill map (feature 2) ----------

/** Mastery evidence needed before a skill can be called a weakness. */
export const MIN_SKILL_ATTEMPTS = 3;

export type SkillScoreRow = { skill: string; mastery: number; attemptsCount: number };

export type SkillEntry<K extends string> = { key: K; mastery: number | null; attempts: number };

export type SkillMap = {
  types: SkillEntry<QuestionType>[];
  skills: SkillEntry<Skill>[];
  weakestType: SkillEntry<QuestionType> | null;
  weakestSkill: SkillEntry<Skill> | null;
};

/** Question types that train each sub-skill best (where a weak sub-skill sends the learner). */
export const SKILL_PRACTICE_TYPES: Record<Skill, QuestionType[]> = {
  skimming: ["matching_headings", "matching_information"],
  scanning: ["short_answer", "diagram_label_completion", "matching_information"],
  detail: ["true_false_not_given", "note_completion", "table_completion"],
  main_idea: ["matching_headings", "multiple_choice"],
  inference: ["yes_no_not_given", "multiple_choice", "matching_features"],
  paraphrase: ["matching_sentence_endings", "summary_completion", "true_false_not_given"],
  vocabulary: ["summary_completion", "sentence_completion"],
};

export function buildSkillMap(rows: SkillScoreRow[]): SkillMap {
  const byKey = new Map(rows.map((r) => [r.skill, r]));
  const entry = <K extends string>(key: K, stored: string): SkillEntry<K> => {
    const r = byKey.get(stored);
    return { key, mastery: r && r.attemptsCount > 0 ? r.mastery : null, attempts: r?.attemptsCount ?? 0 };
  };
  const types = QUESTION_TYPES.map((t) => entry(t, t));
  const skills = SKILLS.map((s) => entry(s, `skill:${s}`));
  return { types, skills, weakestType: weakest(types), weakestSkill: weakest(skills) };
}

function weakest<K extends string>(entries: SkillEntry<K>[]): SkillEntry<K> | null {
  const known = entries.filter((e) => e.mastery !== null && e.attempts >= MIN_SKILL_ATTEMPTS);
  if (known.length === 0) return null;
  return known.reduce((a, b) => (b.mastery! < a.mastery! || (b.mastery === a.mastery && b.attempts > a.attempts) ? b : a));
}
