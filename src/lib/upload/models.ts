import { z } from "zod";
import { QuestionGroupSchema, type Paragraph, type QuestionGroup } from "../content/schema";
import { createOpenRouterChat, extractJson, type ChatFn, type ChatMessage, type ContentPart } from "../generation/openrouter";
import { TYPE_FORMATS } from "../generation/prompts";
import type { Usage } from "../generation/types";
import { DraftQuestionSchema, type DraftQuestion } from "./own-questions";

/**
 * Model calls for own material (feature 30):
 * - readUpload: a vision model (OPENROUTER_MODEL_VISION) reads the passage text (and, for path 1, the book's
 *   questions and answer key) from a photo, image or PDF. The uploader checks and corrects everything after.
 * - generateUploadQuestions (path 2): the content model (OPENROUTER_MODEL_CONTENT) writes questions for the
 *   confirmed text. No blind verification and no IELTS rule check (decision 2026-12-08): shown as "not verified".
 * UPLOAD_MOCK=1 (e2e, unit tests) uses free deterministic stand-ins: no OpenRouter calls.
 */

export type UploadModels = { chat: ChatFn; visionModel: string; contentModel: string; mock: boolean };

export function uploadModels(): UploadModels {
  if (process.env.UPLOAD_MOCK === "1") return { chat: mockChat, visionModel: "mock/vision", contentModel: "mock/content", mock: true };
  const visionModel = process.env.OPENROUTER_MODEL_VISION;
  const contentModel = process.env.OPENROUTER_MODEL_CONTENT;
  if (!visionModel) throw new Error("OPENROUTER_MODEL_VISION is not set (add it to .env.local)");
  if (!contentModel) throw new Error("OPENROUTER_MODEL_CONTENT is not set (add it to .env.local)");
  return { chat: createOpenRouterChat(), visionModel, contentModel, mock: false };
}

export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export type AcceptedType = (typeof ACCEPTED_TYPES)[number];
/** Photos are shrunk in the browser first (long side ≤ 2000 px); this is the hard server limit. */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_PDF_BYTES = 8 * 1024 * 1024;

const ReadSchema = z.object({
  title: z.string().default(""),
  paragraphs: z.array(z.string()).default([]),
  questions: z.array(z.unknown()).optional().catch(undefined),
});

/**
 * Questions read from a page, one by one: a model often writes null for a field that does not apply (maxWords on a
 * TRUE/FALSE item) or a number for an answer. Those are tidied; an item that still does not fit is dropped, not the
 * whole list. The uploader checks every question afterwards anyway.
 */
export function readQuestions(raw: unknown[] | undefined): DraftQuestion[] {
  const out: DraftQuestion[] = [];
  for (const item of raw ?? []) {
    if (!item || typeof item !== "object") continue;
    const tidy = Object.fromEntries(
      Object.entries(item as Record<string, unknown>)
        .filter(([, v]) => v !== null && v !== undefined)
        .map(([k, v]) => [k, typeof v === "number" && k !== "maxWords" ? String(v) : v]),
    );
    if (typeof tidy.kind === "string") tidy.kind = tidy.kind.toLowerCase();
    if (typeof tidy.maxWords === "number") tidy.maxWords = Math.min(5, Math.max(1, Math.round(tidy.maxWords)));
    const parsed = DraftQuestionSchema.safeParse(tidy);
    if (parsed.success) out.push(parsed.data);
  }
  return out.slice(0, 60);
}

export type ReadResult = { title: string; paragraphs: string[]; questions: DraftQuestion[]; usage: Usage; model: string };

function fileParts(file: { mimeType: AcceptedType; base64: string }): ContentPart[] {
  const url = `data:${file.mimeType};base64,${file.base64}`;
  return file.mimeType === "application/pdf"
    ? [{ type: "file", file: { filename: "upload.pdf", file_data: url } }]
    : [{ type: "image_url", image_url: { url } }];
}

export function readMessages(file: { mimeType: AcceptedType; base64: string }, withQuestions: boolean): ChatMessage[] {
  const questionFormat = `"questions": [{"kind": "tfng"|"ynng"|"mc"|"text"|"paragraph", "prompt": "statement or question", "options": ["option A text", "option B text", ...] (mc only, else []), "answer": "TRUE"|"FALSE"|"NOT GIVEN" (tfng) | "YES"|"NO"|"NOT GIVEN" (ynng) | option letter (mc) | accepted words separated by "/" (text) | paragraph letter (paragraph), "maxWords": 1-5 (text only, from "NO MORE THAN ... WORDS"), "evidenceParagraph": "", "evidenceQuote": ""}]`;
  return [
    {
      role: "system",
      content: `You transcribe reading passages from photos and scans for a student's private study. Copy the text EXACTLY as printed: same words, spelling and punctuation. Do not correct, summarise, translate or add anything. Join lines that belong to the same paragraph; keep paragraph breaks. Leave out page numbers, running headers, footers and the paragraph letters themselves (A, B, C... printed beside paragraphs). If a word is unreadable, write [?].
Return a JSON object only: {"title": "the passage title, or empty", "paragraphs": ["paragraph 1 text", "paragraph 2 text", ...]${
        withQuestions
          ? `, ${questionFormat}}
Also read the questions and the answer key if they are on the pages, in order. Use "kind" to say what each question is: tfng = True/False/Not Given, ynng = Yes/No/Not Given, mc = multiple choice with one answer, text = short answer or completion with words from the passage, paragraph = "which paragraph contains". Skip question types that do not fit these kinds. If there is no answer key, leave "answer" empty: the student will fill it in.`
          : "}"
      }`,
    },
    { role: "user", content: [{ type: "text", text: "Transcribe this." }, ...fileParts(file)] },
  ];
}

export async function readUpload(
  file: { mimeType: AcceptedType; base64: string },
  opts: { withQuestions: boolean; models?: UploadModels },
): Promise<ReadResult> {
  const m = opts.models ?? uploadModels();
  const reply = await m.chat({ model: m.visionModel, messages: readMessages(file, opts.withQuestions), temperature: 0, maxTokens: 8000, json: true });
  const parsed = ReadSchema.parse(extractJson(reply.content));
  return {
    title: parsed.title.trim(),
    paragraphs: parsed.paragraphs.map((p) => p.trim()).filter(Boolean),
    questions: opts.withQuestions ? readQuestions(parsed.questions) : [],
    usage: reply.usage,
    model: reply.model,
  };
}

/** Question plan for a generated set: a common, varied set sized to the text. */
export function generationPlan(paragraphs: number): { type: QuestionGroup["type"]; count: number }[] {
  const n = Math.max(1, paragraphs);
  return [
    { type: "true_false_not_given", count: Math.min(6, Math.max(3, n)) },
    { type: "multiple_choice", count: Math.min(4, Math.max(2, Math.ceil(n / 2))) },
    { type: "short_answer", count: Math.min(4, Math.max(2, Math.ceil(n / 2))) },
  ];
}

export function questionMessages(title: string, paragraphs: Paragraph[]): ChatMessage[] {
  const plan = generationPlan(paragraphs.length);
  return [
    {
      role: "system",
      content: `You write IELTS-style reading questions for a passage a student uploaded. Do NOT change or repeat the passage. Write questions only.
Return a JSON object only: {"questionGroups": [ ...groups... ]}
Group formats (copy field names exactly):
${[...new Set(plan.map((p) => p.type))].map((t) => `- ${TYPE_FORMATS[t]}`).join("\n")}
"skill" is one of: skimming, scanning, detail, main_idea, inference, paraphrase, vocabulary.
Rules: question numbers start at 1 and run without gaps across groups. Evidence quotes are copied exactly from the named paragraph (paragraph letters as given). NOT_GIVEN items have "evidence": []. Short answers are copied exactly from the passage and obey the word limit. Each item has exactly one defensible answer. Reword the passage in statements and questions instead of copying it.`,
    },
    {
      role: "user",
      content: `${JSON.stringify({ title, paragraphs })}

Write these groups, in this order:
${plan.map((p, i) => `${i + 1}. ${p.type}: ${p.count} item(s)`).join("\n")}
Return only the JSON object.`,
    },
  ];
}

const GeneratedSchema = z.object({ questionGroups: z.array(QuestionGroupSchema).min(1) });

export type GenerateResult = { groups: QuestionGroup[]; usage: Usage; model: string };

/**
 * Generates questions for an uploaded text. Only the SHAPE is checked (so the screens can show and grade them),
 * with one retry when the reply does not parse; content is not verified.
 */
export async function generateUploadQuestions(title: string, paragraphs: Paragraph[], opts: { models?: UploadModels } = {}): Promise<GenerateResult> {
  const m = opts.models ?? uploadModels();
  let messages = questionMessages(title, paragraphs);
  const usage: Usage = { promptTokens: 0, completionTokens: 0, cost: 0 };
  let model = m.contentModel;
  for (let attempt = 1; ; attempt++) {
    const reply = await m.chat({ model: m.contentModel, messages, temperature: 0.4, maxTokens: 6000, json: true });
    usage.promptTokens += reply.usage.promptTokens;
    usage.completionTokens += reply.usage.completionTokens;
    usage.cost += reply.usage.cost;
    model = reply.model;
    let problem: string;
    try {
      const parsed = GeneratedSchema.safeParse(extractJson(reply.content));
      if (parsed.success) return { groups: parsed.data.questionGroups, usage, model };
      problem = parsed.error.issues
        .slice(0, 8)
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("\n");
    } catch (err) {
      problem = err instanceof Error ? err.message : String(err);
    }
    if (attempt >= 2) throw new Error(`The question writer returned an unusable reply (${problem.split("\n")[0]})`);
    messages = [
      ...messages,
      { role: "assistant", content: reply.content },
      { role: "user", content: `That JSON does not match the format:\n${problem}\nReturn the complete corrected JSON object only.` },
    ];
  }
}

// ---------- Free stand-in for tests (UPLOAD_MOCK=1) ----------

/** The text the mock "reads" from any file: original, written for the tests. */
export const MOCK_READ = {
  title: "The Quiet Return of the Hedgerow",
  paragraphs: [
    "For centuries, farmers in lowland Britain divided their fields with hedgerows: lines of shrubs and small trees planted close together. They kept animals in, marked who owned which land and gave shelter from the wind.",
    "After 1950 many hedgerows were pulled out so that larger machines could work bigger fields. Farmers were often paid to remove them, and thousands of kilometres disappeared within a few decades.",
    "Ecologists later showed that hedgerows act as corridors for wildlife. Small mammals, insects and birds travel along them between woods, and many species feed or nest nowhere else on a farm.",
    "Today the policy has turned round. Grants now help farmers to plant and repair hedgerows, and volunteers lay old hedges by hand, cutting and bending the stems so that they grow thick again.",
  ],
};

/** Book questions the mock "reads" in path 1 (answers included, one without evidence). */
export const MOCK_QUESTIONS: DraftQuestion[] = [
  { kind: "tfng", prompt: "Hedgerows once helped farmers show which land belonged to them.", options: [], answer: "TRUE", maxWords: 3, evidenceParagraph: "A", evidenceQuote: "marked who owned which land" },
  { kind: "tfng", prompt: "Farmers had to pay a fine for removing hedgerows after 1950.", options: [], answer: "FALSE", maxWords: 3, evidenceParagraph: "", evidenceQuote: "" },
  { kind: "text", prompt: "What do ecologists say hedgerows act as for wildlife?", options: [], answer: "corridors", maxWords: 2, evidenceParagraph: "C", evidenceQuote: "hedgerows act as corridors for wildlife" },
];

const mockChat: ChatFn = async (req) => {
  const usage = { promptTokens: 0, completionTokens: 0, cost: 0 };
  const system = typeof req.messages[0].content === "string" ? req.messages[0].content : "";
  if (req.model === "mock/vision") {
    const withQuestions = system.includes('"questions"');
    return { model: req.model, usage, content: JSON.stringify({ ...MOCK_READ, ...(withQuestions ? { questions: MOCK_QUESTIONS } : {}) }) };
  }
  // Question writer: one TRUE statement per paragraph, quoting its first words as evidence.
  const user = req.messages[req.messages.length - 1].content;
  const json = typeof user === "string" ? user.slice(0, user.lastIndexOf("}") + 1) : "{}";
  const { paragraphs } = JSON.parse(json) as { paragraphs: Paragraph[] };
  const items = paragraphs.map((p, i) => ({
    number: i + 1,
    skill: "detail",
    statement: `Paragraph ${p.label} says: ${p.text.split(/[.:]/)[0].toLowerCase()}.`,
    answer: "TRUE",
    evidence: [{ paragraph: p.label, quote: p.text.split(/[.:]/)[0] }],
  }));
  return {
    model: req.model,
    usage,
    content: JSON.stringify({
      questionGroups: [
        { type: "true_false_not_given", instructions: "Do the following statements agree with the information given in the passage?", items },
      ],
    }),
  };
};
