import { z } from "zod";

/**
 * Content contract for passages and questions.
 * Every passage (hand-written seed or AI-generated) must parse with
 * PassageSchema AND pass validatePassage() before it is stored.
 */

export const TRACKS = ["academic", "general"] as const;
export const TrackSchema = z.enum(TRACKS);

/** Sub-skills tracked per question (skill map, feature 2). */
export const SKILLS = [
  "skimming",
  "scanning",
  "detail",
  "main_idea",
  "inference",
  "paraphrase",
  "vocabulary",
] as const;
export const SkillSchema = z.enum(SKILLS);

export const ParagraphLabelSchema = z.string().regex(/^[A-Z]$/, "Paragraph labels are single capital letters");

export const ParagraphSchema = z.object({
  label: ParagraphLabelSchema,
  text: z.string().min(1),
});

/** Where the answer is supported in the text. `quote` must be an exact substring of the paragraph. */
export const EvidenceSchema = z.object({
  paragraph: ParagraphLabelSchema,
  quote: z.string().min(3),
});

export const OptionSchema = z.object({
  key: z.string().min(1).max(5),
  text: z.string().min(1),
});

/** "NO MORE THAN TWO WORDS AND/OR A NUMBER" → { maxWords: 2, allowNumber: true } */
export const WordLimitSchema = z.object({
  maxWords: z.number().int().min(1).max(5),
  allowNumber: z.boolean(),
});

const AcceptedAnswersSchema = z.array(z.string().min(1)).min(1);

const baseItem = {
  number: z.number().int().min(1),
  skill: SkillSchema,
  evidence: z.array(EvidenceSchema),
};

const baseGroup = {
  instructions: z.string().min(1),
};

// ---------- Judgement types ----------

export const TrueFalseNotGivenSchema = z.object({
  ...baseGroup,
  type: z.literal("true_false_not_given"),
  items: z
    .array(z.object({ ...baseItem, statement: z.string().min(1), answer: z.enum(["TRUE", "FALSE", "NOT_GIVEN"]) }))
    .min(1),
});

export const YesNoNotGivenSchema = z.object({
  ...baseGroup,
  type: z.literal("yes_no_not_given"),
  items: z
    .array(z.object({ ...baseItem, statement: z.string().min(1), answer: z.enum(["YES", "NO", "NOT_GIVEN"]) }))
    .min(1),
});

// ---------- Multiple choice ----------

export const MultipleChoiceSchema = z.object({
  ...baseGroup,
  type: z.literal("multiple_choice"),
  /** How many options the learner must choose per item (IELTS "Choose TWO letters"). Each choice is one mark. */
  selectCount: z.number().int().min(1).max(3),
  items: z
    .array(
      z.object({
        ...baseItem,
        question: z.string().min(1),
        options: z.array(OptionSchema).min(3),
        answer: z.array(z.string().min(1)).min(1),
      }),
    )
    .min(1),
});

// ---------- Matching types ----------

export const MatchingInformationSchema = z.object({
  ...baseGroup,
  type: z.literal("matching_information"),
  allowReuse: z.boolean(),
  items: z.array(z.object({ ...baseItem, statement: z.string().min(1), answer: ParagraphLabelSchema })).min(1),
});

export const MatchingHeadingsSchema = z.object({
  ...baseGroup,
  type: z.literal("matching_headings"),
  headings: z.array(OptionSchema).min(2),
  items: z.array(z.object({ ...baseItem, paragraph: ParagraphLabelSchema, answer: z.string().min(1) })).min(1),
});

export const MatchingFeaturesSchema = z.object({
  ...baseGroup,
  type: z.literal("matching_features"),
  features: z.array(OptionSchema).min(2),
  allowReuse: z.boolean(),
  items: z.array(z.object({ ...baseItem, statement: z.string().min(1), answer: z.string().min(1) })).min(1),
});

export const MatchingSentenceEndingsSchema = z.object({
  ...baseGroup,
  type: z.literal("matching_sentence_endings"),
  endings: z.array(OptionSchema).min(2),
  items: z.array(z.object({ ...baseItem, beginning: z.string().min(1), answer: z.string().min(1) })).min(1),
});

// ---------- Completion types ----------
// Gaps are written as {{n}} where n is the question number.

const gapItem = z.object({ ...baseItem, acceptedAnswers: AcceptedAnswersSchema });

export const SentenceCompletionSchema = z.object({
  ...baseGroup,
  type: z.literal("sentence_completion"),
  wordLimit: WordLimitSchema,
  items: z.array(z.object({ ...baseItem, sentence: z.string().min(1), acceptedAnswers: AcceptedAnswersSchema })).min(1),
});

/** Summary completion: answers come from the passage (wordLimit) OR from a word bank (wordBank, answers are keys). */
export const SummaryCompletionSchema = z.object({
  ...baseGroup,
  type: z.literal("summary_completion"),
  title: z.string().optional(),
  text: z.string().min(1),
  wordLimit: WordLimitSchema.optional(),
  wordBank: z.array(OptionSchema).optional(),
  items: z.array(gapItem).min(1),
});

export const NoteCompletionSchema = z.object({
  ...baseGroup,
  type: z.literal("note_completion"),
  title: z.string().optional(),
  /** One note per line. */
  text: z.string().min(1),
  wordLimit: WordLimitSchema,
  items: z.array(gapItem).min(1),
});

export const TableCompletionSchema = z.object({
  ...baseGroup,
  type: z.literal("table_completion"),
  title: z.string().optional(),
  columns: z.array(z.string()).min(2),
  rows: z.array(z.array(z.string())).min(1),
  wordLimit: WordLimitSchema,
  items: z.array(gapItem).min(1),
});

export const FlowChartCompletionSchema = z.object({
  ...baseGroup,
  type: z.literal("flow_chart_completion"),
  title: z.string().optional(),
  steps: z.array(z.string().min(1)).min(2),
  wordLimit: WordLimitSchema,
  items: z.array(gapItem).min(1),
});

export const DiagramLabelCompletionSchema = z.object({
  ...baseGroup,
  type: z.literal("diagram_label_completion"),
  title: z.string().min(1),
  /** Text description of the diagram (used as alt text, and shown when there is no image). */
  description: z.string().min(1),
  imageUrl: z.string().optional(),
  labels: z.array(z.string().min(1)).min(1),
  wordLimit: WordLimitSchema,
  items: z.array(gapItem).min(1),
});

export const ShortAnswerSchema = z.object({
  ...baseGroup,
  type: z.literal("short_answer"),
  wordLimit: WordLimitSchema,
  items: z.array(z.object({ ...baseItem, question: z.string().min(1), acceptedAnswers: AcceptedAnswersSchema })).min(1),
});

export const QuestionGroupSchema = z.discriminatedUnion("type", [
  TrueFalseNotGivenSchema,
  YesNoNotGivenSchema,
  MultipleChoiceSchema,
  MatchingInformationSchema,
  MatchingHeadingsSchema,
  MatchingFeaturesSchema,
  MatchingSentenceEndingsSchema,
  SentenceCompletionSchema,
  SummaryCompletionSchema,
  NoteCompletionSchema,
  TableCompletionSchema,
  FlowChartCompletionSchema,
  DiagramLabelCompletionSchema,
  ShortAnswerSchema,
]);

export const QUESTION_TYPES = QuestionGroupSchema.options.map((o) => o.shape.type.value);

export const PassageSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  track: TrackSchema,
  /** Estimated band at which a learner can handle this passage (e.g. 5.5). */
  difficulty: z.number().min(3).max(9).multipleOf(0.5),
  topic: z.string().min(1),
  source: z.enum(["original", "ai_generated"]),
  paragraphs: z.array(ParagraphSchema).min(1),
  questionGroups: z.array(QuestionGroupSchema).min(1),
});

export type Track = z.infer<typeof TrackSchema>;
export type Skill = z.infer<typeof SkillSchema>;
export type Paragraph = z.infer<typeof ParagraphSchema>;
export type Evidence = z.infer<typeof EvidenceSchema>;
export type WordLimit = z.infer<typeof WordLimitSchema>;
export type QuestionGroup = z.infer<typeof QuestionGroupSchema>;
export type QuestionType = QuestionGroup["type"];
export type QuestionItem = QuestionGroup["items"][number];
export type Passage = z.infer<typeof PassageSchema>;

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  true_false_not_given: "True / False / Not Given",
  yes_no_not_given: "Yes / No / Not Given",
  multiple_choice: "Multiple choice",
  matching_information: "Matching information",
  matching_headings: "Matching headings",
  matching_features: "Matching features",
  matching_sentence_endings: "Matching sentence endings",
  sentence_completion: "Sentence completion",
  summary_completion: "Summary completion",
  note_completion: "Note completion",
  table_completion: "Table completion",
  flow_chart_completion: "Flow-chart completion",
  diagram_label_completion: "Diagram label completion",
  short_answer: "Short answer",
};

/** Marks an item is worth (multiple choice "choose TWO" = 2 marks). */
export function itemMarks(item: QuestionItem): number {
  return "options" in item ? item.answer.length : 1;
}
