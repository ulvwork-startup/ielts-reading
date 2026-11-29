import type { Passage } from "../../lib/content/schema";

/**
 * Original passage written for this app, about real, well-documented studies
 * (Ebbinghaus 1885; Roediger & Karpicke 2006; Kornell & Bjork 2008; Cepeda et al. 2008).
 * Covers: YNNG, matching features, sentence endings, note completion, flow-chart completion.
 */
export const whyForgettingHelps: Passage = {
  slug: "why-forgetting-helps-us-learn",
  title: "Why Forgetting Helps Us Learn",
  track: "academic",
  difficulty: 7.5,
  topic: "Psychology",
  source: "original",
  paragraphs: [
    {
      label: "A",
      text: "In 1885 the German psychologist Hermann Ebbinghaus published the results of an unusual experiment in which he was both researcher and subject. Over many months he memorised lists of meaningless syllables and then measured how much he could still recall after intervals ranging from twenty minutes to a month. His results produced what is now called the forgetting curve: memory declines steeply in the first hours after learning and then more gradually. Ebbinghaus also noticed that material he relearned after a delay was forgotten more slowly the second time, an early hint of what would later be called the spacing effect.",
    },
    {
      label: "B",
      text: "For most of the following century, this finding attracted surprisingly little attention outside laboratories. Teachers continued to organise courses in blocks, covering one topic thoroughly before moving to the next, and students continued to prepare for examinations by studying intensively the night before. In my view, the persistence of these habits is understandable: cramming does work, at least in the short term, and its effects are immediately visible to the learner. What it does not produce is knowledge that lasts.",
    },
    {
      label: "C",
      text: "The psychologist Robert Bjork has offered an explanation for why learners so often choose the less effective method. He describes certain conditions that make practice feel harder, such as spacing sessions apart or mixing different types of problem, as 'desirable difficulties'. Because these conditions slow down progress during practice, learners tend to conclude that they are not working, even though they lead to better long-term retention. Bjork's work suggests that the feeling of fluency during study is a poor guide to how much has actually been learned.",
    },
    {
      label: "D",
      text: "Testing is one of the most striking examples. In a 2006 study, Henry Roediger and Jeffrey Karpicke asked students to read short prose passages and then either reread them or take a recall test without feedback. On a test given five minutes later, the students who had reread performed better. After a week, however, the pattern was reversed: those who had practised recalling the material remembered considerably more. Researchers now refer to this as the testing effect, and it implies that tests can be tools for learning, not merely ways of measuring it.",
    },
    {
      label: "E",
      text: "A related idea concerns the order of practice. Nate Kornell and Robert Bjork showed participants paintings by a number of artists and asked them to learn each artist's style. When the paintings were interleaved, with different artists mixed together, participants were better at identifying the artist of new paintings than when each artist's works were presented in a block. Strikingly, most participants believed that the blocked presentation had helped them more.",
    },
    {
      label: "F",
      text: "How long should the gaps between study sessions be? A large study led by Nicholas Cepeda found that the best interval depends on how long the information needs to be remembered: the further away the final test, the longer the ideal gap between sessions. I believe this has a clear practical message for anyone preparing for an exam several months ahead. Rather than studying each topic once, they should return to it repeatedly, allowing enough time between sessions for some forgetting to occur. Forgetting, in this sense, is not the enemy of learning but part of the process.",
    },
  ],
  questionGroups: [
    {
      type: "yes_no_not_given",
      instructions:
        "Do the following statements agree with the claims of the writer in the reading passage? Write YES if the statement agrees with the claims of the writer, NO if the statement contradicts the claims of the writer, or NOT GIVEN if it is impossible to say what the writer thinks about this.",
      items: [
        {
          number: 1,
          skill: "inference",
          statement: "It is easy to see why students continue to cram before examinations.",
          answer: "YES",
          evidence: [{ paragraph: "B", quote: "In my view, the persistence of these habits is understandable" }],
        },
        {
          number: 2,
          skill: "inference",
          statement: "Cramming offers no benefit to learners.",
          answer: "NO",
          evidence: [{ paragraph: "B", quote: "cramming does work, at least in the short term" }],
        },
        {
          number: 3,
          skill: "inference",
          statement: "Schools should stop using examinations that test memory.",
          answer: "NOT_GIVEN",
          evidence: [],
        },
        {
          number: 4,
          skill: "main_idea",
          statement: "Forgetting can play a useful part in learning.",
          answer: "YES",
          evidence: [{ paragraph: "F", quote: "Forgetting, in this sense, is not the enemy of learning but part of the process." }],
        },
      ],
    },
    {
      type: "matching_features",
      instructions:
        "Look at the following findings and the list of researchers below. Match each finding with the correct researcher or researchers, A–E.",
      allowReuse: false,
      features: [
        { key: "A", text: "Hermann Ebbinghaus" },
        { key: "B", text: "Robert Bjork (alone)" },
        { key: "C", text: "Henry Roediger and Jeffrey Karpicke" },
        { key: "D", text: "Nate Kornell and Robert Bjork" },
        { key: "E", text: "Nicholas Cepeda and colleagues" },
      ],
      items: [
        {
          number: 5,
          skill: "paraphrase",
          statement: "Learners preferred a way of presenting examples that was actually less effective.",
          answer: "D",
          evidence: [{ paragraph: "E", quote: "most participants believed that the blocked presentation had helped them more" }],
        },
        {
          number: 6,
          skill: "paraphrase",
          statement: "The best time between study sessions is linked to when the material will be needed.",
          answer: "E",
          evidence: [
            {
              paragraph: "F",
              quote: "the best interval depends on how long the information needs to be remembered",
            },
          ],
        },
        {
          number: 7,
          skill: "detail",
          statement: "Reading material again gives better results than recall practice in the very short term.",
          answer: "C",
          evidence: [{ paragraph: "D", quote: "On a test given five minutes later, the students who had reread performed better." }],
        },
        {
          number: 8,
          skill: "paraphrase",
          statement: "Memory loss is fastest soon after information has been learned.",
          answer: "A",
          evidence: [{ paragraph: "A", quote: "memory declines steeply in the first hours after learning" }],
        },
      ],
    },
    {
      type: "matching_sentence_endings",
      instructions: "Complete each sentence with the correct ending, A–F, below.",
      endings: [
        { key: "A", text: "was remembered for longer than before." },
        { key: "B", text: "is an unreliable sign of how much has been learned." },
        { key: "C", text: "improved people's ability to classify examples they had not seen." },
        { key: "D", text: "made the task feel easier for participants." },
        { key: "E", text: "should be avoided before an important examination." },
        { key: "F", text: "reduces the need for teachers to give feedback." },
      ],
      items: [
        {
          number: 9,
          skill: "paraphrase",
          beginning: "Ebbinghaus found that material relearned after a delay",
          answer: "A",
          evidence: [{ paragraph: "A", quote: "material he relearned after a delay was forgotten more slowly the second time" }],
        },
        {
          number: 10,
          skill: "paraphrase",
          beginning: "According to Bjork, the sense that study is going smoothly",
          answer: "B",
          evidence: [
            {
              paragraph: "C",
              quote: "the feeling of fluency during study is a poor guide to how much has actually been learned",
            },
          ],
        },
        {
          number: 11,
          skill: "paraphrase",
          beginning: "Mixing paintings by different artists together",
          answer: "C",
          evidence: [{ paragraph: "E", quote: "participants were better at identifying the artist of new paintings" }],
        },
      ],
    },
    {
      type: "note_completion",
      instructions: "Complete the notes below. Choose ONE WORD AND/OR A NUMBER from the passage for each answer.",
      title: "The testing effect (Roediger and Karpicke, 2006)",
      wordLimit: { maxWords: 1, allowNumber: true },
      text: [
        "Students read short prose passages",
        "Group 1: read the passages again",
        "Group 2: took a recall test without {{12}}",
        "After five minutes: the rereading group did better",
        "After one {{13}}: the testing group remembered more",
        "Conclusion: tests can be tools for {{14}}, not only for measurement",
      ].join("\n"),
      items: [
        {
          number: 12,
          skill: "detail",
          acceptedAnswers: ["feedback"],
          evidence: [{ paragraph: "D", quote: "take a recall test without feedback" }],
        },
        {
          number: 13,
          skill: "scanning",
          acceptedAnswers: ["week"],
          evidence: [{ paragraph: "D", quote: "After a week, however, the pattern was reversed" }],
        },
        {
          number: 14,
          skill: "detail",
          acceptedAnswers: ["learning"],
          evidence: [{ paragraph: "D", quote: "tests can be tools for learning, not merely ways of measuring it" }],
        },
      ],
    },
    {
      type: "flow_chart_completion",
      instructions: "Complete the flow chart below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      title: "The writer's advice for long-term exam preparation",
      wordLimit: { maxWords: 2, allowNumber: false },
      steps: [
        "Find out how far away the final {{15}} is",
        "Study a topic, then leave a gap long enough for some {{16}} to happen",
        "Return to the topic {{17}} instead of studying it only once",
      ],
      items: [
        {
          number: 15,
          skill: "scanning",
          acceptedAnswers: ["test"],
          evidence: [{ paragraph: "F", quote: "the further away the final test, the longer the ideal gap between sessions" }],
        },
        {
          number: 16,
          skill: "paraphrase",
          acceptedAnswers: ["forgetting"],
          evidence: [{ paragraph: "F", quote: "allowing enough time between sessions for some forgetting to occur" }],
        },
        {
          number: 17,
          skill: "detail",
          acceptedAnswers: ["repeatedly"],
          evidence: [{ paragraph: "F", quote: "they should return to it repeatedly" }],
        },
      ],
    },
  ],
};
