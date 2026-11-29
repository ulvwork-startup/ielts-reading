import type { QuestionType } from "../content/schema";

export type Usage = { promptTokens: number; completionTokens: number; cost: number };

/** What to generate: one passage. */
export type PassageSpec = {
  /** Stable id; also the slug, so re-running the bank skips finished passages. */
  id: string;
  targetBand: number;
  topic: string;
  /** Approximate word count of the passage. */
  words: number;
  paragraphs: number;
  /** Question groups in order, with item counts. */
  groups: { type: QuestionType; count: number }[];
};

/** The blind solver's answer to one item and how it compares with the key. */
export type ItemVerification = {
  number: number;
  type: QuestionType;
  verifierAnswer: string | string[] | null;
  verifierReason: string;
  agrees: boolean;
};

export type GenerationRecord = {
  specId: string;
  targetBand: number;
  generatorModel: string;
  verifierModel: string;
  /** Number of generator calls including repairs. */
  generatorCalls: number;
  usage: { generator: Usage; verifier: Usage; totalCost: number };
  verification: ItemVerification[];
  disagreements: number;
  /** Why the passage is not auto-approved (empty when approved). */
  flags: string[];
  generatedAt: string;
  reviewedAt?: string;
};
