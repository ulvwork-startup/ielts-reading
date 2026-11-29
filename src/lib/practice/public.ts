import type { Passage, QuestionGroup } from "../content/schema";

/**
 * Client-safe views of content: everything the learner may see BEFORE submitting.
 * Answers and evidence are removed here, on the server, so they never reach the browser early.
 */
const SECRET_ITEM_KEYS = ["answer", "acceptedAnswers", "evidence"] as const;

type StripItem<I> = Omit<I, (typeof SECRET_ITEM_KEYS)[number]>;
type PublicGroupOf<G> = G extends { items: (infer I)[] } ? Omit<G, "items"> & { items: StripItem<I>[] } : never;

export type PublicQuestionGroup = PublicGroupOf<QuestionGroup>;
export type PublicQuestionItem = PublicQuestionGroup["items"][number];

export type PublicPassage = Omit<Passage, "questionGroups"> & {
  wordCount: number;
  questionGroups: PublicQuestionGroup[];
};

export function toPublicGroup(group: QuestionGroup): PublicQuestionGroup {
  const items = group.items.map((item) =>
    Object.fromEntries(
      Object.entries(item).filter(([key]) => !(SECRET_ITEM_KEYS as readonly string[]).includes(key)),
    ),
  );
  return { ...group, items } as PublicQuestionGroup;
}

export function toPublicPassage(passage: Passage & { wordCount: number }): PublicPassage {
  return {
    slug: passage.slug,
    title: passage.title,
    track: passage.track,
    difficulty: passage.difficulty,
    topic: passage.topic,
    source: passage.source,
    paragraphs: passage.paragraphs,
    wordCount: passage.wordCount,
    questionGroups: passage.questionGroups.map(toPublicGroup),
  };
}
