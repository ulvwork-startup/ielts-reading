import type { QuestionType } from "../content/schema";

/**
 * Strategy content for one lesson per question type (feature 8).
 * Lessons follow worked example → guided practice (hints, item-by-item checking) → independent practice,
 * fading support as the learner improves (worked-example / fading effect; Sweller, Renkl).
 */
export type LessonContent = {
  type: QuestionType;
  title: string;
  /** One sentence on what the question type tests. */
  tests: string;
  /** The strategy, in the order a strong candidate applies it. */
  steps: string[];
  traps: string[];
  timeTip: string;
};

export const LESSONS: Record<QuestionType, LessonContent> = {
  true_false_not_given: {
    type: "true_false_not_given",
    title: "True / False / Not Given",
    tests: "Whether you can tell what the text states, what it contradicts and what it simply does not say.",
    steps: [
      "Read the statement and underline its key claim: who or what, and what is said about it (including words like all, only, always, most).",
      "Scan for the part of the text on the same topic; the questions follow the order of the text.",
      "Read that sentence carefully and compare meanings, not words: the text usually paraphrases.",
      "Same meaning → TRUE. Opposite meaning → FALSE. Topic present but this exact claim missing → NOT GIVEN.",
    ],
    traps: [
      "Using your own knowledge: only the passage counts.",
      "Calling something FALSE because it is not mentioned: FALSE needs a sentence that says the opposite.",
      "Ignoring qualifiers: 'some' vs 'all', 'may' vs 'will' often decide the answer.",
    ],
    timeTip: "About one minute per statement. If you cannot find the topic at all, it is often NOT GIVEN: move on and come back.",
  },
  yes_no_not_given: {
    type: "yes_no_not_given",
    title: "Yes / No / Not Given",
    tests: "Whether you can identify the writer's opinions and claims, not just facts.",
    steps: [
      "Notice that the statement is about the writer's view: look for opinion language in the text (I believe, it seems, unfortunately, clearly).",
      "Find the section where the writer discusses that topic.",
      "Decide whether the writer agrees (YES), disagrees (NO) or never gives a view on this point (NOT GIVEN).",
    ],
    traps: [
      "Confusing other people's views quoted in the text with the writer's own view.",
      "Treating a fact the writer reports as the writer's opinion.",
      "Choosing NO when the writer simply says nothing about the point.",
    ],
    timeTip: "Opinions often sit at the start or end of paragraphs and in the last paragraph: check there first.",
  },
  multiple_choice: {
    type: "multiple_choice",
    title: "Multiple choice",
    tests: "Detailed understanding of one part of the text, with plausible wrong options.",
    steps: [
      "Read the question stem (not the options yet) and find the matching part of the text.",
      "Read that part carefully and form your own answer.",
      "Now check every option against the text; cross out options that are false, not mentioned or only half true.",
      "For 'choose TWO', treat each option as a True/False check.",
    ],
    traps: [
      "Options that repeat words from the text but change the meaning.",
      "Options that are true in general but do not answer the question asked.",
      "Choosing more letters than asked: that scores zero.",
    ],
    timeTip: "Questions follow the order of the text, so each one narrows where to look for the next.",
  },
  matching_information: {
    type: "matching_information",
    title: "Matching information",
    tests: "Scanning for specific details (an example, a reason, a description) and finding which paragraph contains them.",
    steps: [
      "Read all statements first and note the type of information each asks for (an example of…, a reason for…, a comparison…).",
      "Read the passage paragraph by paragraph; after each one, check which statements it could match.",
      "Match on meaning: the paragraph will paraphrase the statement.",
    ],
    traps: [
      "Matching on a shared word instead of the actual information.",
      "Assuming each paragraph is used once: letters may be used more than once.",
      "The information is often a detail inside a paragraph, not its main idea.",
    ],
    timeTip: "This type does not follow text order. Do it after other question groups on the same passage, when you already know the text.",
  },
  matching_headings: {
    type: "matching_headings",
    title: "Matching headings",
    tests: "Identifying the main idea of each paragraph.",
    steps: [
      "Read the list of headings and note the key idea of each.",
      "For each paragraph, read the first and last sentences and skim the rest to find what the WHOLE paragraph is about.",
      "Summarise the paragraph in a few words of your own, then pick the heading that matches that summary.",
      "Cross out used headings; if two seem possible, decide which covers the paragraph best.",
    ],
    traps: [
      "Headings that match just one detail or example in the paragraph.",
      "Headings that use a word from the paragraph but describe a different idea.",
      "Forgetting that there are extra headings you will not use.",
    ],
    timeTip: "Do headings first: the overview helps with the other question groups.",
  },
  matching_features: {
    type: "matching_features",
    title: "Matching features",
    tests: "Connecting statements to the right person, group, place or date in the text.",
    steps: [
      "Scan the text for each name or feature in the list and mark where it appears (names are easy to spot).",
      "Read the sentences around each name to see what is said about it.",
      "Match each statement to the feature whose sentences express the same idea.",
    ],
    traps: [
      "Several features mentioned in the same sentence: check who actually said or did it.",
      "A name that appears more than once: read every mention.",
      "Statements are paraphrased; the same words rarely appear.",
    ],
    timeTip: "Mark every occurrence of each name first; then the matching is quick.",
  },
  matching_sentence_endings: {
    type: "matching_sentence_endings",
    title: "Matching sentence endings",
    tests: "Understanding a single idea precisely enough to complete it correctly.",
    steps: [
      "Read the sentence beginning and find the part of the text it refers to (beginnings follow the text order).",
      "Read that part and predict how the sentence should end.",
      "Choose the ending that matches the meaning; check that the full sentence is also grammatical.",
    ],
    traps: [
      "Endings that are grammatically fine but say something the text does not.",
      "Endings that are true statements from another part of the text.",
    ],
    timeTip: "Use grammar to remove impossible endings quickly, then decide on meaning.",
  },
  sentence_completion: {
    type: "sentence_completion",
    title: "Sentence completion",
    tests: "Finding a precise detail and copying it correctly.",
    steps: [
      "Check the word limit and predict the type of word needed (noun, number, adjective…).",
      "Scan for the part of the text that matches the sentence; the sentence is a paraphrase.",
      "Copy the missing word(s) exactly from the text and check the sentence reads correctly.",
    ],
    traps: [
      "Going over the word limit: the answer is marked wrong.",
      "Changing the form of the word (plural, tense): copy it as it appears.",
      "Spelling mistakes: answers must be spelled correctly.",
    ],
    timeTip: "Questions follow the order of the text.",
  },
  summary_completion: {
    type: "summary_completion",
    title: "Summary completion",
    tests: "Following a section of the text and recognising how it has been reworded.",
    steps: [
      "Read the summary title and the whole summary first to find which section of the text it covers.",
      "For each gap, predict the meaning and the type of word needed.",
      "Find the matching sentence in the text. With a word list, choose the word that fits both meaning and grammar; without one, copy words exactly.",
    ],
    traps: [
      "Word-list options that fit the grammar but not the meaning.",
      "Word-list options that appear in the text but in a different context.",
    ],
    timeTip: "Summaries usually follow the order of one section, so once you find the start, keep reading forward.",
  },
  note_completion: {
    type: "note_completion",
    title: "Note completion",
    tests: "Picking out key facts and copying them accurately.",
    steps: [
      "Use the notes' title and headings to find the right section of the text.",
      "For each gap, predict what kind of word is missing.",
      "Find the fact in the text and copy it exactly, within the word limit.",
    ],
    traps: ["Notes leave out small words, so they look different from the text.", "Going over the word limit."],
    timeTip: "Notes follow the text order; use the headings as signposts.",
  },
  table_completion: {
    type: "table_completion",
    title: "Table completion",
    tests: "Locating specific details and organising them by category.",
    steps: [
      "Read the column and row headings to understand how the information is organised.",
      "Use the filled cells to predict what each gap needs (a number, a name, a noun).",
      "Scan for the row's topic in the text and copy the missing word(s) exactly.",
    ],
    traps: ["Taking a word from the wrong row or column.", "Going over the word limit."],
    timeTip: "Tables are usually filled in reading order down the rows.",
  },
  flow_chart_completion: {
    type: "flow_chart_completion",
    title: "Flow-chart completion",
    tests: "Following the steps of a process or a sequence of events.",
    steps: [
      "Read the flow chart from top to bottom to understand the process.",
      "Find the start of the process in the text; the steps usually follow its order.",
      "For each gap, find the step in the text and copy the missing word(s) exactly.",
    ],
    traps: ["Mixing up the order of steps.", "Copying a word from a neighbouring step."],
    timeTip: "Once you find the first step, read forward: the rest is usually close by.",
  },
  diagram_label_completion: {
    type: "diagram_label_completion",
    title: "Diagram label completion",
    tests: "Matching descriptions of an object's parts to the right words in the text.",
    steps: [
      "Look at the diagram description and labels to see which object or structure it shows.",
      "Find the paragraph that describes this object (usually one or two paragraphs).",
      "Match each label's description to a part named in the text and copy the word(s) exactly.",
    ],
    traps: ["Using a word from the text that describes a different part.", "Going over the word limit."],
    timeTip: "The answers are usually close together in one paragraph.",
  },
  short_answer: {
    type: "short_answer",
    title: "Short-answer questions",
    tests: "Finding specific facts (names, numbers, places) quickly.",
    steps: [
      "Read the question word (what, which, how many) to know what kind of answer you need.",
      "Scan for key words or their synonyms; numbers and names are easy to spot.",
      "Answer with words copied from the text, within the word limit. You do not need a full sentence.",
    ],
    traps: ["Writing more words than allowed.", "Answering a different question (e.g. 'where' instead of 'when')."],
    timeTip: "Questions follow the order of the text.",
  },
};

/** Lesson order: most common, foundational types first. */
export const LESSON_ORDER: QuestionType[] = [
  "true_false_not_given",
  "multiple_choice",
  "matching_headings",
  "matching_information",
  "sentence_completion",
  "summary_completion",
  "yes_no_not_given",
  "short_answer",
  "note_completion",
  "table_completion",
  "flow_chart_completion",
  "matching_features",
  "matching_sentence_endings",
  "diagram_label_completion",
];

/**
 * The six most frequent Academic question types. Passing these unlocks interleaved practice (feature 10):
 * learners first build each skill separately, then practise choosing the right strategy for mixed types.
 */
export const CORE_LESSONS: QuestionType[] = LESSON_ORDER.slice(0, 6);

/** URL segment for a lesson: true_false_not_given → true-false-not-given */
export const typeSlug = (t: QuestionType) => t.replace(/_/g, "-");

/** Share of marks needed in independent practice to pass a lesson (mastery learning, feature 3). */
export const PASS_THRESHOLD = 0.8;
