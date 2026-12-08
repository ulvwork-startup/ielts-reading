import { nightTrains } from "../../content/seed/night-trains";
import type { QuestionType } from "../content/schema";
import { maxCopiedRun, PARAPHRASE_FROM_BAND } from "../content/standards";
import type { PublicPassage } from "../practice/public";
import type { ChatMessage } from "./openrouter";
import type { PassageSpec } from "./types";

/** Exact JSON shape of every question type (the contract in src/lib/content/schema.ts). */
export const TYPE_FORMATS: Record<QuestionType, string> = {
  true_false_not_given: `{"type":"true_false_not_given","instructions":"...","items":[{"number":1,"skill":"detail","statement":"...","answer":"TRUE"|"FALSE"|"NOT_GIVEN","evidence":[{"paragraph":"B","quote":"exact text"}]}]}`,
  yes_no_not_given: `{"type":"yes_no_not_given","instructions":"...","items":[{"number":1,"skill":"inference","statement":"(about the WRITER'S claims/views)","answer":"YES"|"NO"|"NOT_GIVEN","evidence":[...]}]}`,
  multiple_choice: `{"type":"multiple_choice","instructions":"Choose the correct letter, A, B, C or D.","selectCount":1,"items":[{"number":1,"skill":"detail","question":"...","options":[{"key":"A","text":"..."},{"key":"B","text":"..."},{"key":"C","text":"..."},{"key":"D","text":"..."}],"answer":["C"],"evidence":[...]}]}  (for "Choose TWO letters, A–E": selectCount 2, five options, answer has 2 keys, and the item uses TWO question numbers, so the next item number is number+2)`,
  matching_information: `{"type":"matching_information","instructions":"Which paragraph contains the following information? You may use any letter more than once.","allowReuse":true,"items":[{"number":1,"skill":"scanning","statement":"a description of ...","answer":"D","evidence":[...]}]}`,
  matching_headings: `{"type":"matching_headings","instructions":"Choose the correct heading for each paragraph from the list of headings below.","headings":[{"key":"i","text":"..."},{"key":"ii","text":"..."}],"items":[{"number":1,"skill":"main_idea","paragraph":"B","answer":"iii","evidence":[...]}]}  (at least 2 more headings than items; each heading and each paragraph used once)`,
  matching_features: `{"type":"matching_features","instructions":"Match each statement with the correct ..., A–E.","features":[{"key":"A","text":"..."}],"allowReuse":false,"items":[{"number":1,"skill":"scanning","statement":"...","answer":"C","evidence":[...]}]}`,
  matching_sentence_endings: `{"type":"matching_sentence_endings","instructions":"Complete each sentence with the correct ending, A–F, below.","endings":[{"key":"A","text":"..."}],"items":[{"number":1,"skill":"paraphrase","beginning":"...","answer":"B","evidence":[...]}]}  (at least 2 more endings than items; each ending used once)`,
  sentence_completion: `{"type":"sentence_completion","instructions":"Complete the sentences below. Choose ONE WORD ONLY from the passage for each answer.","wordLimit":{"maxWords":1,"allowNumber":false},"items":[{"number":1,"skill":"detail","sentence":"... {{1}} ...","acceptedAnswers":["word"],"evidence":[...]}]}`,
  summary_completion: `EITHER word bank: {"type":"summary_completion","instructions":"Complete the summary using the list of words, A–H, below.","title":"...","text":"... {{1}} ... {{2}} ...","wordBank":[{"key":"A","text":"..."}],"items":[{"number":1,"skill":"paraphrase","acceptedAnswers":["F"],"evidence":[...]}]}  OR from the passage: same but "wordLimit":{"maxWords":2,"allowNumber":false} instead of "wordBank" and acceptedAnswers are exact passage words. Never both.`,
  note_completion: `{"type":"note_completion","instructions":"Complete the notes below. Choose ONE WORD ONLY from the passage for each answer.","title":"...","wordLimit":{"maxWords":1,"allowNumber":false},"text":"line 1\\nline with {{1}}\\nline with {{2}}","items":[{"number":1,"skill":"detail","acceptedAnswers":["..."],"evidence":[...]}]}`,
  table_completion: `{"type":"table_completion","instructions":"Complete the table below. Choose NO MORE THAN TWO WORDS from the passage for each answer.","title":"...","wordLimit":{"maxWords":2,"allowNumber":false},"columns":["...","..."],"rows":[["...","... {{1}} ..."],["...","..."]],"items":[{"number":1,"skill":"detail","acceptedAnswers":["..."],"evidence":[...]}]}`,
  flow_chart_completion: `{"type":"flow_chart_completion","instructions":"Complete the flow chart below. Choose NO MORE THAN TWO WORDS from the passage for each answer.","title":"...","wordLimit":{"maxWords":2,"allowNumber":false},"steps":["step with {{1}}","next step","step with {{2}}"],"items":[{"number":1,"skill":"detail","acceptedAnswers":["..."],"evidence":[...]}]}`,
  diagram_label_completion: `{"type":"diagram_label_completion","instructions":"Label the diagram below. Choose NO MORE THAN TWO WORDS from the passage for each answer.","title":"...","description":"one-sentence description of what the diagram shows","wordLimit":{"maxWords":2,"allowNumber":false},"labels":["label with {{1}}","label with {{2}}"],"items":[{"number":1,"skill":"scanning","acceptedAnswers":["..."],"evidence":[...]}]}  (only for passages that describe a physical object, device or structure)`,
  short_answer: `{"type":"short_answer","instructions":"Answer the questions below. Choose NO MORE THAN THREE WORDS AND/OR A NUMBER from the passage for each answer.","wordLimit":{"maxWords":3,"allowNumber":true},"items":[{"number":1,"skill":"scanning","question":"...?","acceptedAnswers":["..."],"evidence":[...]}]}`,
};

function bandGuidance(band: number): string {
  if (band <= 4.5)
    return "Very accessible: short sentences (10–14 words), mostly common everyday vocabulary, concrete topic, clear topic sentences, few academic words. Questions test direct details with obvious locations in the text, with light paraphrase.";
  if (band <= 5.5)
    return "Accessible: mostly short-to-medium sentences (12–17 words), common vocabulary with some academic words explained by context, clear paragraph structure. Questions use simple paraphrase.";
  if (band <= 6.5)
    return "Typical IELTS Academic: medium sentences (16–22 words), academic register, some complex sentences and academic vocabulary. Questions rely on paraphrase and synonyms; distractors are plausible.";
  if (band <= 7.5)
    return "Demanding: longer sentences (18–26 words) with subordinate clauses, abstract and academic vocabulary, contrasting views and hedging. Questions require careful paraphrase recognition and some inference; distractors repeat words from the text with changed meaning. At least a third of the items need information from two or more sentences (give each of those sentences as evidence) or an inference.";
  return "Very demanding: dense argument, long complex sentences, sophisticated vocabulary, the writer's stance and competing theories. Questions require inference, fine distinctions (e.g. FALSE vs NOT GIVEN) and understanding of the writer's views. At least a third of the items need information from two or more sentences (give each of those sentences as evidence) or an inference; distractors repeat words from the text with changed meaning.";
}

export function generationMessages(spec: PassageSpec): ChatMessage[] {
  const labels = Array.from({ length: spec.paragraphs }, (_, i) => String.fromCharCode(65 + i)).join(", ");
  const types = [...new Set(spec.groups.map((g) => g.type))];
  const totalItems = spec.groups.reduce((n, g) => n + g.count, 0);
  const plan = spec.groups.map((g, i) => `${i + 1}. ${g.type}: ${g.count} item(s)`).join("\n");

  const system = `You are an experienced writer of IELTS Academic Reading materials. You write ORIGINAL passages and questions that match the real test's style and difficulty, and you are meticulous about answer keys.

Output a single JSON object and nothing else. It must follow this exact contract:
{"slug": string, "title": string, "track": "academic", "difficulty": number, "topic": string, "source": "ai_generated", "paragraphs": [{"label": "A", "text": "..."}], "questionGroups": [ ...groups... ]}

Group formats (copy field names exactly):
${types.map((t) => `- ${TYPE_FORMATS[t]}`).join("\n")}

"skill" is one of: skimming, scanning, detail, main_idea, inference, paraphrase, vocabulary.

Hard rules (a program checks every one; a single violation rejects the passage):
1. Question numbers start at 1 and run without gaps across all groups, in group order.
2. Every "evidence.quote" is copied CHARACTER FOR CHARACTER from the paragraph named in "evidence.paragraph" (same punctuation, same apostrophes). Keep quotes short: the key clause, 5–25 words.
3. Every item has at least one evidence quote, EXCEPT judgement items whose answer is NOT_GIVEN, which must have "evidence": [].
4. Completion answers ("acceptedAnswers") are copied exactly from the passage, obey the word limit (numbers like 1,200 count as a number, not a word), and the first accepted answer must appear in the passage text. Put each {{n}} gap exactly once in its template.
5. Word-bank summaries: acceptedAnswers is a single key from the word bank; each key used at most once; include at least 3 distractor words.
6. FALSE/NO means the passage clearly contradicts the statement. NOT_GIVEN means the passage neither confirms nor contradicts it, even by inference. Each judgement group of 3+ items contains at least one of each answer.
7. There is exactly one defensible answer per item (or exactly selectCount for "choose TWO"). Distractors must be clearly wrong on careful reading but tempting on a quick reading.
8. Matching headings/endings: more options than items; each used once.
9. Facts must be accurate. Do NOT invent statistics, dates, studies, quotations or named researchers. Use well-established general knowledge; prefer descriptions like "researchers have found" over fabricated specifics. If you name a real person or study, only state what is well documented.
10. British spelling. Neutral academic tone. No headings inside paragraphs. Paragraph labels are single capital letters in order.
11. Text order (official IELTS rule): in multiple_choice, true_false_not_given, yes_no_not_given, matching_sentence_endings, sentence_completion and short_answer, item 1's answer comes before item 2's answer in the passage, and so on. Matching information/headings/features and summary-type tasks need not follow text order.
12. Paraphrase (official tests never copy the text into the question): a question stem, statement, sentence beginning, or the line of a summary/note/table/flow chart around a gap may share at most ${maxCopiedRun(spec.targetBand)} consecutive words with its evidence.${spec.targetBand >= PARAPHRASE_FROM_BAND ? " True/False/Not Given, Yes/No/Not Given and multiple-choice statements also reuse no more than a few of the evidence's content words." : ""} Reword with synonyms and changed structure; the gap answer itself is still copied exactly from the passage.
13. If options can be reused (allowReuse true) the instructions say "You may use any letter more than once"; otherwise they do not mention reuse.
14. Summary, note, table, flow-chart and diagram answers usually come from one part of the text (two or three neighbouring paragraphs), and the summary covers that part, not the whole passage.

Here is a complete example of a valid passage at band 6.5 (follow its structure, not its topic):
${JSON.stringify(nightTrains)}`;

  const user = `Write one new passage.

- Topic: ${spec.topic}
- Target band (difficulty): ${spec.targetBand.toFixed(1)}. ${bandGuidance(spec.targetBand)}
- Length: about ${spec.words} words in ${spec.paragraphs} paragraphs labelled ${labels}.
- Slug: "${spec.id}"
- Question groups, in this order (${totalItems} items in total):
${plan}

Before writing the JSON, silently check every rule above, especially that each evidence quote and each completion answer appears verbatim in the passage. Return only the JSON object.`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

export function repairMessages(previous: ChatMessage[], reply: string, problems: string[]): ChatMessage[] {
  return [
    ...previous,
    { role: "assistant", content: reply },
    {
      role: "user",
      content: `The automatic checker found these problems:
${problems.map((p) => `- ${p}`).join("\n")}

Fix every problem (usually by copying quotes/answers exactly from the passage, or rewording a question) and return the complete corrected JSON object only.`,
    },
  ];
}

/** The verifier sees the passage and questions WITHOUT answers or evidence and answers like a strong candidate. */
export function verificationMessages(passage: PublicPassage): ChatMessage[] {
  return [
    {
      role: "system",
      content: `You are a top-scoring IELTS candidate. Answer reading questions using ONLY the passage, exactly as the instructions say.

Answer formats:
- true_false_not_given: "TRUE" | "FALSE" | "NOT_GIVEN"; yes_no_not_given: "YES" | "NO" | "NOT_GIVEN"
- multiple_choice: an array of option letters, e.g. ["B"] or ["A","D"] when asked to choose two
- matching types: the option key ("iii", "C") or paragraph letter
- summary with a word bank: the word-bank letter
- other completion and short answers: words copied exactly from the passage, within the word limit

Return a JSON object only: {"answers": {"<question number>": {"answer": <answer>, "reason": "<one short sentence citing the passage>"}}}. For a "choose two" item use its first number.`,
    },
    {
      role: "user",
      content: JSON.stringify({
        title: passage.title,
        paragraphs: passage.paragraphs,
        questionGroups: passage.questionGroups,
      }),
    },
  ];
}
