import type { Passage } from "../../lib/content/schema";

/** Original passage written for this app. Covers: TFNG, matching headings, sentence completion, diagram labels, short answer. */
export const beesInTheCity: Passage = {
  slug: "bees-in-the-city",
  title: "Bees in the City",
  track: "academic",
  difficulty: 5.5,
  topic: "Ecology",
  source: "original",
  paragraphs: [
    {
      label: "A",
      text: "For most people, the word 'bee' brings to mind a single insect: the honeybee, living in a wooden hive and producing honey for its keeper. Yet the honeybee is just one of roughly 20,000 bee species known to science, and the great majority of these lead very different lives. Most wild bees are solitary. Each female builds her own small nest, gathers pollen for her young and dies before they emerge. They make no honey, have no queen, and rarely sting.",
    },
    {
      label: "B",
      text: "Over the past two decades, beekeeping has become fashionable in many large cities. Hives have appeared on the roofs of offices, hotels and museums, and companies often advertise them as evidence of their concern for the environment. The intention is usually good, but some ecologists have begun to question whether more hives are always better. Honeybee colonies can contain tens of thousands of workers, and in areas where flowers are limited, these large colonies may take food that wild bees need.",
    },
    {
      label: "C",
      text: "This concern has encouraged researchers to look more closely at what urban bees actually require. Food is the most obvious need. Bees feed almost entirely on nectar and pollen, so a city with long gaps between flowering seasons can leave them hungry. Gardens planted only with ornamental species are a particular problem, since many popular varieties have been bred for colour or size and offer little nectar. Native wildflowers, by contrast, often provide food from early spring until late autumn.",
    },
    {
      label: "D",
      text: "Shelter is the second requirement, and it is often overlooked. Around seventy per cent of solitary bee species nest underground, digging tunnels in bare, sunny soil. In cities, such soil is scarce: it is usually covered by paving, buildings or neatly cut grass. The remaining species nest above ground in hollow plant stems, beetle holes in dead wood or cracks in old walls, and these sites are also removed when parks are kept too tidy.",
    },
    {
      label: "E",
      text: "Some city councils have responded by installing 'bee hotels'. A typical design is a wooden box divided into sections, each packed with hollow stems or blocks of wood drilled with narrow holes. A sloping roof keeps the nesting material dry, and the box is fixed to a sunny wall at least one metre above the ground. Experts warn, however, that a bee hotel is only useful when flowers grow nearby, because a female bee may make dozens of trips to collect enough food for a single egg.",
    },
  ],
  questionGroups: [
    {
      type: "true_false_not_given",
      instructions:
        "Do the following statements agree with the information given in the reading passage? Write TRUE if the statement agrees with the information, FALSE if the statement contradicts the information, or NOT GIVEN if there is no information on this.",
      items: [
        {
          number: 1,
          skill: "paraphrase",
          statement: "Most kinds of bee live alone rather than in large groups.",
          answer: "TRUE",
          evidence: [{ paragraph: "A", quote: "Most wild bees are solitary." }],
        },
        {
          number: 2,
          skill: "detail",
          statement: "Solitary bees produce small amounts of honey.",
          answer: "FALSE",
          evidence: [{ paragraph: "A", quote: "They make no honey" }],
        },
        {
          number: 3,
          skill: "scanning",
          statement: "Urban beekeeping is more popular in Europe than in North America.",
          answer: "NOT_GIVEN",
          evidence: [],
        },
        {
          number: 4,
          skill: "paraphrase",
          statement: "Some businesses use rooftop hives to show that they care about nature.",
          answer: "TRUE",
          evidence: [
            {
              paragraph: "B",
              quote: "companies often advertise them as evidence of their concern for the environment",
            },
          ],
        },
      ],
    },
    {
      type: "matching_headings",
      instructions:
        "The reading passage has five paragraphs, A–E. Choose the correct heading for paragraphs B–E from the list of headings below.",
      headings: [
        { key: "i", text: "A shortage of places to nest" },
        { key: "ii", text: "Why honey production is falling" },
        { key: "iii", text: "Doubts about a popular trend" },
        { key: "iv", text: "Homes that need a nearby food supply" },
        { key: "v", text: "The importance of flowers in every season" },
        { key: "vi", text: "How bees communicate with each other" },
        { key: "vii", text: "The risks of being stung" },
      ],
      items: [
        {
          number: 5,
          skill: "main_idea",
          paragraph: "B",
          answer: "iii",
          evidence: [{ paragraph: "B", quote: "some ecologists have begun to question whether more hives are always better" }],
        },
        {
          number: 6,
          skill: "main_idea",
          paragraph: "C",
          answer: "v",
          evidence: [{ paragraph: "C", quote: "Native wildflowers, by contrast, often provide food from early spring until late autumn." }],
        },
        {
          number: 7,
          skill: "main_idea",
          paragraph: "D",
          answer: "i",
          evidence: [{ paragraph: "D", quote: "In cities, such soil is scarce" }],
        },
        {
          number: 8,
          skill: "main_idea",
          paragraph: "E",
          answer: "iv",
          evidence: [{ paragraph: "E", quote: "a bee hotel is only useful when flowers grow nearby" }],
        },
      ],
    },
    {
      type: "sentence_completion",
      instructions: "Complete the sentences below. Choose ONE WORD ONLY from the passage for each answer.",
      wordLimit: { maxWords: 1, allowNumber: false },
      items: [
        {
          number: 9,
          skill: "detail",
          sentence: "Many garden plants have been bred to look attractive and produce very little {{9}}.",
          acceptedAnswers: ["nectar"],
          evidence: [{ paragraph: "C", quote: "offer little nectar" }],
        },
        {
          number: 10,
          skill: "scanning",
          sentence: "Most solitary bees dig their nests in bare, sunny {{10}}.",
          acceptedAnswers: ["soil"],
          evidence: [{ paragraph: "D", quote: "digging tunnels in bare, sunny soil" }],
        },
        {
          number: 11,
          skill: "paraphrase",
          sentence: "Nesting sites disappear when parks are kept too {{11}}.",
          acceptedAnswers: ["tidy"],
          evidence: [{ paragraph: "D", quote: "these sites are also removed when parks are kept too tidy" }],
        },
      ],
    },
    {
      type: "diagram_label_completion",
      instructions: "Label the diagram below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      title: "A typical bee hotel",
      description:
        "A wooden box fixed to a wall. It is divided into sections filled with nesting material and has a sloping top.",
      wordLimit: { maxWords: 2, allowNumber: false },
      labels: [
        "Sloping {{12}}: keeps the nesting material dry",
        "Sections packed with hollow stems or drilled blocks of {{13}}",
        "Fixed to a sunny wall at least one {{14}} above the ground",
      ],
      items: [
        {
          number: 12,
          skill: "scanning",
          acceptedAnswers: ["roof"],
          evidence: [{ paragraph: "E", quote: "A sloping roof keeps the nesting material dry" }],
        },
        {
          number: 13,
          skill: "scanning",
          acceptedAnswers: ["wood"],
          evidence: [{ paragraph: "E", quote: "blocks of wood drilled with narrow holes" }],
        },
        {
          number: 14,
          skill: "scanning",
          acceptedAnswers: ["metre", "meter"],
          evidence: [{ paragraph: "E", quote: "at least one metre above the ground" }],
        },
      ],
    },
    {
      type: "short_answer",
      instructions:
        "Answer the questions below. Choose NO MORE THAN THREE WORDS AND/OR A NUMBER from the passage for each answer.",
      wordLimit: { maxWords: 3, allowNumber: true },
      items: [
        {
          number: 15,
          skill: "scanning",
          question: "Approximately how many species of bee have been identified?",
          acceptedAnswers: ["20,000", "20000", "twenty thousand"],
          evidence: [{ paragraph: "A", quote: "roughly 20,000 bee species known to science" }],
        },
        {
          number: 16,
          skill: "detail",
          question: "Which type of plant offers bees food from the start of spring to the end of autumn?",
          acceptedAnswers: ["native wildflowers", "wildflowers"],
          evidence: [{ paragraph: "C", quote: "Native wildflowers, by contrast, often provide food from early spring until late autumn." }],
        },
      ],
    },
  ],
};
