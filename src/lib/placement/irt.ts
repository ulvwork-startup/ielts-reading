import type { QuestionType, Skill } from "../content/schema";

/**
 * Rasch (1PL) item response model for placement (feature 1).
 *
 * Scale: theta is in logits anchored to IELTS bands, theta = band − 6, so one logit ≈ one band.
 * An item written for band X starts at b = (X − 6) − TARGET_OFFSET: a learner exactly at band X
 * answers it correctly about 62% of the time (roughly how real candidates score at their own band).
 * Question type and sub-skill shift the starting estimate a little; real answers then calibrate
 * each item (see calibrate()).
 */

export const BAND_ANCHOR = 6;
/** b offset so that P(correct) ≈ 0.62 for a learner whose band equals the passage band. */
export const TARGET_OFFSET = 0.5;
export const MIN_BAND = 3.5;
export const MAX_BAND = 9;

export const bandToTheta = (band: number) => band - BAND_ANCHOR;
export const thetaToBand = (theta: number) => theta + BAND_ANCHOR;

/** Reported band: nearest half band, clamped to the scale the bank can measure. */
export const roundBand = (band: number) => Math.min(MAX_BAND, Math.max(MIN_BAND, Math.round(band * 2) / 2));

/** Prior shifts in logits from what is known about each question type (harder types positive). */
export const TYPE_OFFSET: Record<QuestionType, number> = {
  true_false_not_given: 0.2,
  yes_no_not_given: 0.3,
  multiple_choice: 0,
  matching_information: 0.3,
  matching_headings: 0.3,
  matching_features: 0.1,
  matching_sentence_endings: 0,
  sentence_completion: -0.1,
  summary_completion: 0,
  note_completion: -0.2,
  table_completion: -0.2,
  flow_chart_completion: -0.2,
  diagram_label_completion: -0.2,
  short_answer: -0.2,
};

export const SKILL_OFFSET: Record<Skill, number> = {
  skimming: 0,
  scanning: -0.2,
  detail: 0,
  main_idea: 0.1,
  inference: 0.3,
  paraphrase: 0.1,
  vocabulary: 0,
};

/** Starting difficulty of an item before any real answers exist. */
export function priorDifficulty(passageBand: number, type: QuestionType, skill: Skill): number {
  return bandToTheta(passageBand) - TARGET_OFFSET + TYPE_OFFSET[type] + SKILL_OFFSET[skill];
}

export const pCorrect = (theta: number, b: number) => 1 / (1 + Math.exp(-(theta - b)));

/** One scored item. Multi-mark items ("choose TWO") count each mark as one trial at the same difficulty. */
export type Observation = { b: number; marks: number; awarded: number };

/** Fisher information of a set of items at theta. */
export function information(theta: number, items: { b: number; marks: number }[]): number {
  return items.reduce((s, i) => {
    const p = pCorrect(theta, i.b);
    return s + i.marks * p * (1 - p);
  }, 0);
}

/** Prior for learners before any answers: centred on band 5.5, wide enough to reach 3.5 and 9. */
export const ABILITY_PRIOR = { mean: bandToTheta(5.5), sd: 1.5 };

const GRID = Array.from({ length: 161 }, (_, i) => -5 + i * 0.0625); // bands 1 … 11

export type Estimate = { theta: number; se: number };

/** Expected a posteriori (EAP) ability estimate with a normal prior; stable even with all-correct or all-wrong. */
export function estimateAbility(obs: Observation[], prior = ABILITY_PRIOR): Estimate {
  const logPost = GRID.map((t) => {
    let lp = -0.5 * ((t - prior.mean) / prior.sd) ** 2;
    for (const o of obs) {
      const p = pCorrect(t, o.b);
      lp += o.awarded * Math.log(p) + (o.marks - o.awarded) * Math.log(1 - p);
    }
    return lp;
  });
  const max = Math.max(...logPost);
  const w = logPost.map((lp) => Math.exp(lp - max));
  const total = w.reduce((a, b) => a + b, 0);
  const theta = GRID.reduce((s, t, i) => s + t * w[i], 0) / total;
  const variance = GRID.reduce((s, t, i) => s + (t - theta) ** 2 * w[i], 0) / total;
  return { theta, se: Math.sqrt(variance) };
}

/** CEFR level for an IELTS band (Cambridge/IELTS published alignment). */
export function bandToCefr(band: number): "A2" | "B1" | "B2" | "C1" | "C2" {
  if (band >= 8.5) return "C2";
  if (band >= 7) return "C1";
  if (band >= 5.5) return "B2";
  if (band >= 4) return "B1";
  return "A2";
}

// ---------- Calibration ----------

export type Response = { person: string; item: string; marks: number; awarded: number };

export type CalibrationResult = {
  /** Calibrated difficulty for items with enough answers. */
  items: Map<string, { b: number; n: number }>;
  persons: Map<string, number>;
};

/**
 * Re-estimates item difficulties from real answers (joint MAP estimation).
 * Each item is shrunk towards its prior difficulty (sd = priorSd), so a handful of answers
 * nudges it and many answers dominate. Abilities and difficulties are updated in turn.
 * Items with fewer than minResponses answers keep their prior (not returned).
 */
export function calibrate(
  responses: Response[],
  priors: Map<string, number>,
  opts: { iterations?: number; priorSd?: number; minResponses?: number } = {},
): CalibrationResult {
  const { iterations = 20, priorSd = 1, minResponses = 3 } = opts;
  const b = new Map(priors);
  const byPerson = groupBy(responses, (r) => r.person);
  const byItem = groupBy(
    responses.filter((r) => priors.has(r.item)),
    (r) => r.item,
  );
  const theta = new Map<string, number>();

  for (let it = 0; it < iterations; it++) {
    for (const [person, rs] of byPerson) {
      const obs = rs.filter((r) => b.has(r.item)).map((r) => ({ b: b.get(r.item)!, marks: r.marks, awarded: r.awarded }));
      theta.set(person, estimateAbility(obs).theta);
    }
    for (const [item, rs] of byItem) {
      // A few Newton steps on the log posterior of b (normal prior around the starting estimate).
      const mu = priors.get(item)!;
      let x = b.get(item)!;
      for (let k = 0; k < 4; k++) {
        let grad = -(x - mu) / priorSd ** 2;
        let hess = -1 / priorSd ** 2;
        for (const r of rs) {
          const p = pCorrect(theta.get(r.person) ?? 0, x);
          grad += r.marks * p - r.awarded; // d/db of the log-likelihood
          hess -= r.marks * p * (1 - p);
        }
        x -= grad / hess;
      }
      b.set(item, x);
    }
  }

  const items = new Map<string, { b: number; n: number }>();
  for (const [item, rs] of byItem) if (rs.length >= minResponses) items.set(item, { b: b.get(item)!, n: rs.length });
  return { items, persons: theta };
}

function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    const list = m.get(k);
    if (list) list.push(x);
    else m.set(k, [x]);
  }
  return m;
}
