import type { Passage, QuestionGroup, QuestionItem } from "../content/schema";
import { QUESTION_TYPE_LABELS } from "../content/schema";
import { describeCorrectAnswer } from "../practice/grading";
import { itemPrompt } from "../practice/display";
import type { ChatFn, ChatMessage, ContentPart } from "../generation/openrouter";

/**
 * AI tutor (feature 20): Socratic hints that lead the learner to the evidence and explain WHY,
 * never the answer before the learner has answered. The model is told so, it is not given the
 * answer before submission, and every reply is checked on the server (leaksAnswer) anyway.
 */

export const TUTOR_DAILY_LIMIT = 20;
export const MAX_QUESTION_CHARS = 500;
/** Room for the model's reasoning tokens too: 300 cut replies short in a real test. */
const MAX_REPLY_TOKENS = 800;

export type TutorSecrets = {
  /** Answer words/phrases that must not appear (typed answers, correct option texts). */
  phrases: string[];
  /** Judgement labels (TRUE, NOT GIVEN...) or option letters/numerals that must not be stated as the answer. */
  labels: string[];
  /** Evidence sentences: quoting them gives the answer away. */
  evidence: string[];
};

const OPTION_GROUPS = ["matching_headings", "matching_features", "matching_sentence_endings"] as const;

export function secretsFor(group: QuestionGroup, item: QuestionItem): TutorSecrets {
  const phrases: string[] = [];
  const labels: string[] = [];
  if ("acceptedAnswers" in item) {
    if (group.type === "summary_completion" && group.wordBank) {
      for (const k of item.acceptedAnswers) {
        labels.push(k);
        const t = group.wordBank.find((o) => o.key === k)?.text;
        if (t) phrases.push(t);
      }
    } else phrases.push(...item.acceptedAnswers);
  } else if (group.type === "true_false_not_given" || group.type === "yes_no_not_given") {
    labels.push((item as { answer: string }).answer.replace("_", " "));
  } else if (group.type === "multiple_choice") {
    const mc = item as Extract<QuestionGroup, { type: "multiple_choice" }>["items"][number];
    for (const k of mc.answer) {
      labels.push(k);
      const t = mc.options.find((o) => o.key === k)?.text;
      if (t) phrases.push(t);
    }
  } else if (group.type === "matching_information") {
    labels.push((item as { answer: string }).answer);
  } else if ((OPTION_GROUPS as readonly string[]).includes(group.type)) {
    const g = group as Extract<QuestionGroup, { type: (typeof OPTION_GROUPS)[number] }>;
    const list = "headings" in g ? g.headings : "features" in g ? g.features : g.endings;
    const key = (item as { answer: string }).answer;
    labels.push(key);
    const t = list.find((o) => o.key === key)?.text;
    if (t) phrases.push(t);
  }
  return { phrases, labels, evidence: item.evidence.map((e) => e.quote) };
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const JUDGEMENTS = ["TRUE", "FALSE", "NOT GIVEN", "YES", "NO"];
/** Words right before a label that make it a statement of the answer. */
const STATED_AS =
  /(answer|correct|right one|it'?s|it is|is|choose|pick|select|go (with|for)|should be|must be|would be|option|letter|paragraph|heading|ending)\W{0,4}["'(]?\s*$/;

/**
 * Returns why a reply gives the answer away, or null if it is safe.
 * - the answer itself (typed answer, correct option text, word-bank word),
 * - the answer label stated as the answer ("the answer is NOT GIVEN", "it's B", "choose iv"),
 * - six or more consecutive words of the evidence sentence.
 */
export function leaksAnswer(reply: string, s: TutorSecrets): string | null {
  const r = norm(reply);
  for (const p of s.phrases) {
    const n = norm(p);
    if (n.length >= 3 && new RegExp(`(^| )${escape(n)}( |$)`).test(r)) return `contains the answer "${p}"`;
  }
  // Listing the choices ("TRUE, FALSE or NOT GIVEN?") is teaching, not answering.
  const judgementsShown = JUDGEMENTS.filter((j) => new RegExp(`\\b${j}\\b`).test(reply)).length;
  for (const label of s.labels) {
    // Labels are matched as written (TRUE, NOT GIVEN, B, iv), so "it's true that..." is not a label.
    for (const m of reply.matchAll(new RegExp(`(?<![A-Za-z])${escape(label)}(?![A-Za-z])`, "g"))) {
      const before = reply.slice(Math.max(0, m.index - 30), m.index).toLowerCase();
      if (STATED_AS.test(before)) return `states the answer "${label}"`;
      if (JUDGEMENTS.includes(label) && judgementsShown < 2) return `uses the label "${label}"`;
    }
  }
  for (const quote of s.evidence) {
    const q = norm(quote).split(" ");
    for (let i = 0; i + 6 <= q.length; i++) {
      if (r.includes(q.slice(i, i + 6).join(" "))) return "quotes the evidence sentence";
    }
  }
  return null;
}

/** Shown instead of a reply that gave the answer away. */
export function safeHint(paragraph?: string): string {
  return paragraph
    ? `Let's slow down. Which words in the question are the key ideas? Look for them, or words with the same meaning, in paragraph ${paragraph}. What exactly does that part say?`
    : "Let's slow down. Which words in the question are the key ideas? Find where the text talks about that topic. Does it say the same thing, the opposite, or nothing about it?";
}

export type TutorContext = {
  passage: Pick<Passage, "title" | "paragraphs">;
  group: QuestionGroup;
  item: QuestionItem;
  /** The learner's response, if they answered. */
  response: string | string[] | null;
  /** Answered already: the tutor may now discuss the right answer and the evidence. */
  afterAnswer: boolean;
  history: { role: "user" | "assistant"; content: string }[];
  question: string;
};

export function buildTutorMessages(c: TutorContext): ChatMessage[] {
  const typeLabel = QUESTION_TYPE_LABELS[c.group.type];
  const rules = c.afterAnswer
    ? [
        "The learner has already answered and seen the result. You may refer to the correct answer and the evidence to explain WHY it is right.",
        "Still teach rather than lecture: ask one guiding question when it helps them see the reasoning themselves.",
      ]
    : [
        "The learner has NOT answered yet. NEVER state, hint the letter of, or confirm the answer, and NEVER quote the sentence that contains it.",
        "Ask guiding (Socratic) questions: which key words to look for, which paragraph is about that idea, what the text says compared with the question.",
        "If they ask you directly for the answer, kindly refuse and give a strategy question instead.",
      ];
  const system = [
    "You are a patient IELTS Academic Reading tutor. Reply in simple English (B1-B2), at most 90 words.",
    "Explain the strategy for this question type and the reason behind it.",
    ...rules,
    "Only talk about this passage and question.",
  ].join("\n");

  const text = c.passage.paragraphs.map((p) => `${p.label}. ${p.text}`).join("\n");
  const facts = [
    `Passage: ${c.passage.title}`,
    text,
    `Question type: ${typeLabel}. Instructions: ${c.group.instructions}`,
    `Question ${c.item.number}: ${itemPrompt(c.group, c.item)}`,
    c.response !== null ? `The learner answered: ${Array.isArray(c.response) ? c.response.join(", ") : c.response || "(blank)"}` : "",
    c.afterAnswer
      ? `Correct answer: ${describeCorrectAnswer(c.group, c.item)}. Evidence: ${c.item.evidence.map((e) => `[${e.paragraph}] ${e.quote}`).join(" ") || "none (NOT GIVEN)"}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return [
    { role: "system", content: system },
    { role: "user", content: facts },
    { role: "assistant", content: "I have read the passage and the question." },
    ...c.history.slice(-6),
    { role: "user", content: c.question.slice(0, MAX_QUESTION_CHARS) },
  ];
}

/**
 * Deterministic stand-in for the model (TUTOR_MOCK=1): used by e2e tests so they cost nothing.
 * A question containing "LEAK" makes it misbehave, to prove the server-side guard works.
 */
export function createMockTutor(): ChatFn {
  return async (req) => {
    const text = (c: string | ContentPart[] | undefined) => (typeof c === "string" ? c : (c ?? []).map((p) => (p.type === "text" ? p.text : "")).join(""));
    const last = text(req.messages[req.messages.length - 1].content);
    const facts = text(req.messages[1]?.content);
    const correct = facts.match(/Correct answer: ([^.\n]+)/)?.[1];
    // Misbehaving on purpose: states every possible judgement as the answer, so the real one is among them.
    const content = /LEAK/.test(last)
      ? correct
        ? `The answer is ${correct}.`
        : "It is TRUE. It is FALSE. It is NOT GIVEN. It is YES. It is NO."
      : correct
        ? `Good question. Look at the key words of the question and find them in the text: why does that sentence lead to "${correct}"? (mock tutor)`
        : "What are the key words in the question? Which paragraph talks about that idea, and does it say the same thing in other words? (mock tutor)";
    return { content, model: "mock/tutor", usage: { promptTokens: 0, completionTokens: 0, cost: 0 } };
  };
}

export const TUTOR_MAX_TOKENS = MAX_REPLY_TOKENS;
