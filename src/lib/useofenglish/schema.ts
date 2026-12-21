import { z } from "zod";

/**
 * Use of English bank (feature 37): the vocabulary section of university proficiency exams.
 * Three task types, modelled on the common formats (Cambridge "Use of English", Aptis and
 * university exams that copy them): word formation, a gap fill from a word box, and
 * four-option multiple choice. Every sentence has exactly one gap, written as GAP.
 */
export const GAP = "___";

export const LEVELS = ["B1", "B2", "C1"] as const;
export const MC_FOCUS = ["collocation", "phrasal-verb", "confusable", "preposition", "idiom", "structure"] as const;

const sentence = z
  .string()
  .min(10)
  .refine((s) => s.split(GAP).length === 2, { message: `sentence must contain exactly one ${GAP}` });

export const wordFormationItem = z.object({
  id: z.string().regex(/^wf-\d{3}$/),
  level: z.enum(LEVELS),
  sentence,
  /** The stem the learner changes, shown in capitals. */
  root: z.string().regex(/^[A-Z]+$/),
  /** Accepted spellings, lower case. The first one is shown as the answer. */
  answers: z.array(z.string().regex(/^[a-z' -]+$/)).min(1),
  explanation: z.string().min(10),
});

export const wordBoxSet = z.object({
  id: z.string().regex(/^wb-\d{2}$/),
  level: z.enum(LEVELS),
  topic: z.string().min(2),
  /** Shown in the box; more words than gaps, so the last gaps are not a free pick. */
  words: z.array(z.string().regex(/^[a-z' -]+$/)).min(6),
  items: z
    .array(z.object({ id: z.string().regex(/^wb-\d{2}-\d$/), sentence, answer: z.string(), explanation: z.string().min(10) }))
    .length(5),
});

export const multipleChoiceItem = z.object({
  id: z.string().regex(/^mc-\d{3}$/),
  level: z.enum(LEVELS),
  focus: z.enum(MC_FOCUS),
  sentence,
  options: z.array(z.string().min(1)).length(4),
  /** Index into options. */
  answer: z.number().int().min(0).max(3),
  explanation: z.string().min(10),
});

export const vocabularyBank = z
  .object({ wordFormation: z.array(wordFormationItem), wordBox: z.array(wordBoxSet), multipleChoice: z.array(multipleChoiceItem) })
  .superRefine((bank, ctx) => {
    const ids = new Set<string>();
    const seen = (id: string, path: (string | number)[]) => {
      if (ids.has(id)) ctx.addIssue({ code: "custom", message: `duplicate id ${id}`, path });
      ids.add(id);
    };
    bank.wordFormation.forEach((it, i) => {
      seen(it.id, ["wordFormation", i]);
      // The task is to change the word: the root itself is never an accepted answer.
      if (it.answers.includes(it.root.toLowerCase())) ctx.addIssue({ code: "custom", message: `${it.id}: answer equals root`, path: ["wordFormation", i] });
    });
    bank.wordBox.forEach((set, i) => {
      seen(set.id, ["wordBox", i]);
      if (new Set(set.words).size !== set.words.length) ctx.addIssue({ code: "custom", message: `${set.id}: repeated box word`, path: ["wordBox", i] });
      const answers = set.items.map((it) => it.answer);
      if (new Set(answers).size !== answers.length) ctx.addIssue({ code: "custom", message: `${set.id}: two gaps share an answer`, path: ["wordBox", i] });
      set.items.forEach((it, j) => {
        seen(it.id, ["wordBox", i, "items", j]);
        if (!it.id.startsWith(`${set.id}-`)) ctx.addIssue({ code: "custom", message: `${it.id}: not in ${set.id}`, path: ["wordBox", i, "items", j] });
        if (!set.words.includes(it.answer)) ctx.addIssue({ code: "custom", message: `${it.id}: answer not in the box`, path: ["wordBox", i, "items", j] });
      });
    });
    bank.multipleChoice.forEach((it, i) => {
      seen(it.id, ["multipleChoice", i]);
      if (new Set(it.options).size !== 4) ctx.addIssue({ code: "custom", message: `${it.id}: repeated option`, path: ["multipleChoice", i] });
    });
  });

export type WordFormationItem = z.infer<typeof wordFormationItem>;
export type WordBoxSet = z.infer<typeof wordBoxSet>;
export type MultipleChoiceItem = z.infer<typeof multipleChoiceItem>;
export type VocabularyBank = z.infer<typeof vocabularyBank>;
