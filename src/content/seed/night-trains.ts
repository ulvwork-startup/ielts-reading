import type { Passage } from "../../lib/content/schema";

/** Original passage written for this app. Covers: matching information, summary (word bank), table, multiple choice (one and two answers). */
export const nightTrains: Passage = {
  slug: "the-return-of-the-night-train",
  title: "The Return of the Night Train",
  track: "academic",
  difficulty: 6.5,
  topic: "Transport",
  source: "original",
  paragraphs: [
    {
      label: "A",
      text: "For much of the twentieth century, sleeper trains were an ordinary part of European travel. Passengers boarded in the evening, slept in narrow bunks as the train crossed borders, and woke up in another country. By the early 2000s, however, many of these services had disappeared. Low-cost airlines could carry passengers between capital cities in a couple of hours, often for less than the price of a sleeping compartment, and rail companies found the old trains expensive to maintain.",
    },
    {
      label: "B",
      text: "The decline seemed final when Germany's national rail operator ended its own sleeper services in 2016. Yet in the same year, Austria's state railway took a surprising decision: it bought part of the German fleet, kept several of the routes running and launched them under a new brand, Nightjet. Critics predicted that the gamble would fail. Instead, demand grew steadily, and on popular routes trains were frequently sold out weeks in advance.",
    },
    {
      label: "C",
      text: "Several factors explain this revival. The most widely discussed is concern about climate change. A journey by rail typically produces far less carbon dioxide per passenger than the same trip by air, and a growing number of travellers say that they want to reduce their flying. However, surveys suggest that environmental worries are rarely the only motive. Many passengers value the fact that a night train turns travel time into sleeping time, so that a business traveller can attend a morning meeting without paying for a hotel the night before.",
    },
    {
      label: "D",
      text: "Running a sleeper service remains difficult. Each train carries far fewer passengers than a daytime train of the same length, because beds take up much more space than seats. Staff must work through the night, and the carriages, which spend the day standing in stations, earn money for only part of every twenty-four hours. In addition, a route that crosses several countries must pay a separate charge to each national rail network for the use of its tracks, and these charges vary widely.",
    },
    {
      label: "E",
      text: "Operators have experimented with new designs to make the economics work. Recent trains include small 'pods' for single travellers, which offer more privacy than a traditional six-bed compartment but use far less space than a private cabin. Some companies also sell a wider range of tickets, from inexpensive reclining seats to luxury cabins with their own shower, in the hope of attracting both students and wealthier customers on the same train.",
    },
    {
      label: "F",
      text: "Whether the revival will last is still uncertain. Supporters argue that governments should treat night trains as a public service and reduce track charges for them, as they already do for some regional lines. Others point out that new high-speed lines may make many night routes unnecessary: if a journey can be completed in five or six hours during the day, few passengers will choose to spend the night on board. For now, the sleeper train's future depends less on nostalgia than on whether it can offer something that neither aircraft nor fast daytime trains can match.",
    },
  ],
  questionGroups: [
    {
      type: "matching_information",
      instructions:
        "The reading passage has six paragraphs, A–F. Which paragraph contains the following information? You may use any letter more than once.",
      allowReuse: true,
      items: [
        {
          number: 1,
          skill: "scanning",
          statement: "a reason why sleeper carriages earn less than daytime ones",
          answer: "D",
          evidence: [{ paragraph: "D", quote: "earn money for only part of every twenty-four hours" }],
        },
        {
          number: 2,
          skill: "paraphrase",
          statement: "a forecast that turned out to be wrong",
          answer: "B",
          evidence: [{ paragraph: "B", quote: "Critics predicted that the gamble would fail." }],
        },
        {
          number: 3,
          skill: "paraphrase",
          statement: "a suggestion for how governments could help night trains",
          answer: "F",
          evidence: [{ paragraph: "F", quote: "governments should treat night trains as a public service and reduce track charges for them" }],
        },
        {
          number: 4,
          skill: "scanning",
          statement: "an example of accommodation designed for people travelling alone",
          answer: "E",
          evidence: [{ paragraph: "E", quote: "small 'pods' for single travellers" }],
        },
      ],
    },
    {
      type: "summary_completion",
      instructions: "Complete the summary using the list of words, A–H, below.",
      title: "Why passengers choose night trains",
      text: "Concern about the environment is the reason most often {{5}} for the popularity of sleeper trains, as rail travel generally creates less carbon dioxide than flying. However, research indicates that this is seldom passengers' {{6}} reason. Night trains also allow people to {{7}} while they travel, and business travellers can save the cost of a {{8}}.",
      wordBank: [
        { key: "A", text: "discussed" },
        { key: "B", text: "only" },
        { key: "C", text: "work" },
        { key: "D", text: "hotel" },
        { key: "E", text: "ticket" },
        { key: "F", text: "main" },
        { key: "G", text: "eat" },
        { key: "H", text: "sleep" },
      ],
      items: [
        {
          number: 5,
          skill: "paraphrase",
          acceptedAnswers: ["A"],
          evidence: [{ paragraph: "C", quote: "The most widely discussed is concern about climate change." }],
        },
        {
          number: 6,
          skill: "inference",
          acceptedAnswers: ["B"],
          evidence: [{ paragraph: "C", quote: "environmental worries are rarely the only motive" }],
        },
        {
          number: 7,
          skill: "paraphrase",
          acceptedAnswers: ["H"],
          evidence: [{ paragraph: "C", quote: "a night train turns travel time into sleeping time" }],
        },
        {
          number: 8,
          skill: "detail",
          acceptedAnswers: ["D"],
          evidence: [{ paragraph: "C", quote: "without paying for a hotel the night before" }],
        },
      ],
    },
    {
      type: "table_completion",
      instructions: "Complete the table below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      title: "Difficulties of running a sleeper service",
      wordLimit: { maxWords: 2, allowNumber: false },
      columns: ["Difficulty", "Details"],
      rows: [
        ["Capacity", "Sleeping berths need considerably more {{9}} than ordinary seating"],
        ["Staffing", "Employees have to work through the {{10}}"],
        ["Track access", "A separate {{11}} must be paid to each national network"],
      ],
      items: [
        {
          number: 9,
          skill: "detail",
          acceptedAnswers: ["space"],
          evidence: [{ paragraph: "D", quote: "beds take up much more space than seats" }],
        },
        {
          number: 10,
          skill: "detail",
          acceptedAnswers: ["night"],
          evidence: [{ paragraph: "D", quote: "Staff must work through the night" }],
        },
        {
          number: 11,
          skill: "detail",
          acceptedAnswers: ["charge"],
          evidence: [{ paragraph: "D", quote: "must pay a separate charge to each national rail network" }],
        },
      ],
    },
    {
      type: "multiple_choice",
      instructions: "Choose TWO letters, A–E.",
      selectCount: 2,
      items: [
        {
          number: 12,
          skill: "detail",
          question: "Which TWO reasons does the writer give for the decline of sleeper trains in the early 2000s?",
          options: [
            { key: "A", text: "competition from cheap airlines" },
            { key: "B", text: "the high cost of keeping old trains running" },
            { key: "C", text: "a fall in the number of business travellers" },
            { key: "D", text: "new safety rules for trains crossing borders" },
            { key: "E", text: "the opening of high-speed railway lines" },
          ],
          answer: ["A", "B"],
          evidence: [
            { paragraph: "A", quote: "Low-cost airlines could carry passengers between capital cities in a couple of hours" },
            { paragraph: "A", quote: "rail companies found the old trains expensive to maintain" },
          ],
        },
      ],
    },
    {
      type: "multiple_choice",
      instructions: "Choose the correct letter, A, B, C or D.",
      selectCount: 1,
      items: [
        {
          number: 14,
          skill: "main_idea",
          question: "What is the writer's main point in paragraph F?",
          options: [
            { key: "A", text: "Night trains will certainly disappear once high-speed lines are built." },
            { key: "B", text: "Governments already support night trains in the same way as regional lines." },
            { key: "C", text: "Night trains will survive only if they offer something other transport cannot." },
            { key: "D", text: "Most people choose night trains because they feel nostalgic about them." },
          ],
          answer: ["C"],
          evidence: [
            {
              paragraph: "F",
              quote: "depends less on nostalgia than on whether it can offer something that neither aircraft nor fast daytime trains can match",
            },
          ],
        },
      ],
    },
  ],
};
