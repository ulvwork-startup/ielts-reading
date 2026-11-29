import type { QuestionType } from "../content/schema";
import type { PassageSpec } from "./types";

/**
 * The Academic bank: 10 levels (band 4.0–8.5) × 6 topics = 60 passages.
 * Topics get more abstract as the level rises; question-type plans rotate so every type appears at many levels.
 */
export const BANDS = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5] as const;

type Topic = { topic: string; physical?: boolean };

const TOPICS: Record<(typeof BANDS)[number], Topic[]> = {
  4: [
    { topic: "The history of the bicycle", physical: true },
    { topic: "Why people need sleep" },
    { topic: "Community gardens in cities" },
    { topic: "How lighthouses work", physical: true },
    { topic: "The life of the octopus" },
    { topic: "School lunches around the world" },
  ],
  4.5: [
    { topic: "The invention of paper money" },
    { topic: "How camels survive in the desert" },
    { topic: "Recycling plastic bottles" },
    { topic: "The first public libraries" },
    { topic: "How a refrigerator keeps food cold", physical: true },
    { topic: "The health benefits of walking" },
  ],
  5: [
    { topic: "Living near a volcano" },
    { topic: "The history of the tea trade" },
    { topic: "How wind turbines produce electricity", physical: true },
    { topic: "The long journeys of migrating birds" },
    { topic: "The history of chocolate" },
    { topic: "Why some animals hibernate" },
  ],
  5.5: [
    { topic: "The rise of shared electric scooters in cities" },
    { topic: "Coral reefs under pressure" },
    { topic: "How the traditional mechanical clock works", physical: true },
    { topic: "Growing up with two languages" },
    { topic: "How the ancient Egyptian pyramids were built" },
    { topic: "Urban noise and health" },
  ],
  6: [
    { topic: "Vertical farming" },
    { topic: "The global economics of coffee" },
    { topic: "Designing buildings to survive earthquakes", physical: true },
    { topic: "Why local languages disappear" },
    { topic: "Turning seawater into drinking water" },
    { topic: "The science of animal camouflage" },
  ],
  6.5: [
    { topic: "Why people procrastinate" },
    { topic: "Rewilding: returning land to nature" },
    { topic: "A short history of timekeeping" },
    { topic: "Microplastics in the ocean" },
    { topic: "Citizen science: the public as researchers" },
    { topic: "The domestication of the dog" },
  ],
  7: [
    { topic: "Retreating glaciers and water supply" },
    { topic: "The printing press and the spread of ideas" },
    { topic: "Invasive species on islands" },
    { topic: "Nudges: small changes that shape behaviour" },
    { topic: "How mapmaking changed exploration" },
    { topic: "Sleep and memory" },
  ],
  7.5: [
    { topic: "The ethics of bringing back extinct species" },
    { topic: "Urban heat islands" },
    { topic: "The origins of writing systems" },
    { topic: "Antibiotic resistance" },
    { topic: "Why people contribute to open-source software" },
    { topic: "Listening to ecosystems: soundscape ecology" },
  ],
  8: [
    { topic: "How children acquire language: competing theories" },
    { topic: "Can happiness be measured across nations?" },
    { topic: "The promise and risks of deep-sea mining" },
    { topic: "How reliable is eyewitness memory?" },
    { topic: "Capturing carbon from the air", physical: true },
    { topic: "Quarantine through history" },
  ],
  8.5: [
    { topic: "The scientific study of consciousness" },
    { topic: "The tragedy of the commons revisited" },
    { topic: "Fairness in algorithmic decision-making" },
    { topic: "How plate tectonics won acceptance" },
    { topic: "Ocean acidification" },
    { topic: "The economics of attention" },
  ],
};

type Plan = { type: QuestionType; count: number }[];

/** Six general plans plus one for topics about a physical object (diagram labelling). Base counts for mid levels. */
const PLANS: Plan[] = [
  [
    { type: "true_false_not_given", count: 5 },
    { type: "matching_information", count: 4 },
    { type: "sentence_completion", count: 4 },
  ],
  [
    { type: "multiple_choice", count: 4 },
    { type: "note_completion", count: 4 },
    { type: "short_answer", count: 4 },
  ],
  [
    { type: "matching_headings", count: 5 },
    { type: "true_false_not_given", count: 4 },
    { type: "summary_completion", count: 4 },
  ],
  [
    { type: "yes_no_not_given", count: 5 },
    { type: "multiple_choice", count: 4 },
    { type: "summary_completion", count: 4 },
  ],
  [
    { type: "matching_features", count: 4 },
    { type: "table_completion", count: 4 },
    { type: "true_false_not_given", count: 5 },
  ],
  [
    { type: "matching_sentence_endings", count: 4 },
    { type: "flow_chart_completion", count: 4 },
    { type: "multiple_choice", count: 4 },
  ],
];

const DIAGRAM_PLAN: Plan = [
  { type: "diagram_label_completion", count: 4 },
  { type: "true_false_not_given", count: 4 },
  { type: "short_answer", count: 4 },
];

const WORDS: Record<(typeof BANDS)[number], number> = {
  4: 380,
  4.5: 450,
  5: 520,
  5.5: 600,
  6: 680,
  6.5: 750,
  7: 800,
  7.5: 850,
  8: 900,
  8.5: 950,
};

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

export function bankPlan(): PassageSpec[] {
  const specs: PassageSpec[] = [];
  BANDS.forEach((band, bandIdx) => {
    TOPICS[band].forEach((t, i) => {
      const base = t.physical ? DIAGRAM_PLAN : PLANS[(bandIdx + i) % PLANS.length];
      // Fewer items at low levels, one more at the top.
      const adjust = band <= 5 ? -1 : band >= 8 ? 0 : 0;
      const paragraphs = band <= 5 ? 5 : band <= 6.5 ? 6 : 7;
      const groups = base.map((g) => ({
        type: g.type,
        count: Math.min(g.type === "matching_headings" ? paragraphs - 1 : 99, Math.max(3, g.count + adjust)),
      }));
      specs.push({
        id: `b${String(band * 10).padStart(2, "0")}-${slugify(t.topic)}`,
        targetBand: band,
        topic: t.topic,
        words: WORDS[band],
        paragraphs,
        groups,
      });
    });
  });
  return specs;
}
