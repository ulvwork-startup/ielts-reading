import { describe, expect, it } from "vitest";
import { SEED_PASSAGES } from "@/content/seed";
import type { QuestionGroup } from "@/lib/content/schema";
import { buildTutorMessages, createMockTutor, leaksAnswer, safeHint, secretsFor } from "./tutor";

const all = SEED_PASSAGES.flatMap((p) => p.questionGroups.map((g) => ({ p, g })));
const groupOf = (type: QuestionGroup["type"]) => all.find((x) => x.g.type === type)!;

describe("tutor answer guard", () => {
  const tf = groupOf("true_false_not_given");
  const tfItem = tf.g.items.find((i) => "answer" in i && i.answer === "NOT_GIVEN") ?? tf.g.items[0];
  const tfSecrets = secretsFor(tf.g, tfItem);

  it("blocks a judgement stated as the answer, in any wording", () => {
    const label = tfSecrets.labels[0];
    for (const reply of [`The answer is ${label}.`, `It's ${label}, because the text never says that.`, `${label}.`, `You should choose ${label}.`])
      expect(leaksAnswer(reply, tfSecrets), reply).not.toBeNull();
  });

  it("allows Socratic hints that list the options or use ordinary words", () => {
    for (const reply of [
      "Is the statement TRUE, FALSE or NOT GIVEN? What does the text say about this exact idea?",
      "It's true that the topic appears in the text, but does the text make this exact claim?",
      "Look for the key words. Which paragraph talks about that idea?",
    ])
      expect(leaksAnswer(reply, tfSecrets), reply).toBeNull();
  });

  it("blocks quoting six or more words of the evidence sentence", () => {
    const { g } = groupOf("sentence_completion");
    const item = g.items.find((i) => i.evidence.length > 0)!;
    const s = secretsFor(g, item);
    const words = item.evidence[0].quote.split(" ");
    expect(leaksAnswer(`Read this: "${words.slice(0, 7).join(" ")}"`, s)).toMatch(/evidence|answer/);
    expect(leaksAnswer(`The text talks about ${words.slice(0, 2).join(" ")}.`, { ...s, phrases: [] })).toBeNull();
  });

  it("blocks typed answers and correct option texts", () => {
    const sc = groupOf("short_answer");
    const item = sc.g.items[0];
    const s = secretsFor(sc.g, item);
    const answer = (item as { acceptedAnswers: string[] }).acceptedAnswers[0];
    expect(leaksAnswer(`Maybe the word is ${answer}?`, s)).toMatch(/answer/);

    const mh = groupOf("matching_headings");
    const hs = secretsFor(mh.g, mh.g.items[0]);
    expect(hs.phrases[0].length).toBeGreaterThan(5);
    expect(leaksAnswer(`A good heading would be "${hs.phrases[0]}".`, hs)).not.toBeNull();
    expect(leaksAnswer(`I think it is ${hs.labels[0]}.`, hs)).not.toBeNull();
    expect(leaksAnswer("Read the first and last sentence of the paragraph: what is the main idea?", hs)).toBeNull();
  });

  it("covers every item in the seed passages (each has something to protect)", () => {
    for (const { g } of all)
      for (const item of g.items) {
        const s = secretsFor(g, item);
        expect(s.phrases.length + s.labels.length + s.evidence.length, `${g.type} ${item.number}`).toBeGreaterThan(0);
      }
  });

  it("has a safe fallback hint", () => {
    expect(safeHint("C")).toContain("paragraph C");
    expect(leaksAnswer(safeHint("C"), tfSecrets)).toBeNull();
  });
});

describe("tutor prompt", () => {
  const { p, g } = groupOf("true_false_not_given");
  const item = g.items[0];

  it("never gives the model the answer before the learner answers", () => {
    const msgs = buildTutorMessages({ passage: p, group: g, item, response: null, afterAnswer: false, history: [], question: "What is the answer?" });
    const all = msgs.map((m) => m.content).join("\n");
    expect(all).not.toMatch(/Correct answer:/);
    expect(msgs[0].content).toMatch(/NEVER state/);
    expect(msgs.at(-1)!.content).toBe("What is the answer?");
  });

  it("explains with the answer and evidence after the learner answered", () => {
    const msgs = buildTutorMessages({ passage: p, group: g, item, response: "TRUE", afterAnswer: true, history: [], question: "Why?" });
    expect(msgs[1].content).toMatch(/Correct answer:/);
    expect(msgs[1].content).toMatch(/The learner answered: TRUE/);
  });

  it("mock tutor is free and deterministic", async () => {
    const chat = createMockTutor();
    const r = await chat({ model: "x", messages: buildTutorMessages({ passage: p, group: g, item, response: null, afterAnswer: false, history: [], question: "help" }) });
    expect(r.usage.cost).toBe(0);
    expect(r.content).toMatch(/key words/);
  });
});
