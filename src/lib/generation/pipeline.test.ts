import { describe, expect, it } from "vitest";
import { nightTrains } from "@/content/seed/night-trains";
import { answerKey } from "../practice/grading";
import type { ChatFn, ChatRequest } from "./openrouter";
import { extractJson } from "./openrouter";
import { checkCandidate, decideStatus, generatePassage } from "./pipeline";
import { bankPlan } from "./plan";
import { bankReport } from "./report";
import type { PassageSpec } from "./types";

const spec: PassageSpec = {
  id: "b65-test-night-trains",
  targetBand: 6.5,
  topic: "Night trains",
  words: 500,
  paragraphs: 6,
  groups: nightTrains.questionGroups.map((g) => ({ type: g.type, count: g.items.length })),
};

const usage = { promptTokens: 1000, completionTokens: 500, cost: 0.01 };

/** Fake OpenRouter: generator replies come from a queue; verifier answers with the given responses. */
function fakeChat(generatorReplies: string[], verifierAnswers: Record<string, unknown>): ChatFn & { calls: ChatRequest[] } {
  const calls: ChatRequest[] = [];
  const fn = (async (req: ChatRequest) => {
    calls.push(req);
    if (req.model === "verifier") return { content: JSON.stringify({ answers: verifierAnswers }), model: req.model, usage };
    const content = generatorReplies.shift();
    if (content === undefined) throw new Error("no more generator replies");
    return { content, model: req.model, usage };
  }) as ChatFn & { calls: ChatRequest[] };
  fn.calls = calls;
  return fn;
}

const goodReply = "```json\n" + JSON.stringify({ ...nightTrains, slug: "whatever", source: "original" }) + "\n```";
const correctAnswers = Object.fromEntries(
  Object.entries(answerKey(nightTrains)).map(([n, a]) => [n, { answer: a, reason: "because" }]),
);
const cfg = (chat: ChatFn) => ({ chat, generatorModel: "generator", verifierModel: "verifier" });

describe("generatePassage", () => {
  it("auto-approves a valid passage the blind solver fully agrees with", async () => {
    const chat = fakeChat([goodReply], correctAnswers);
    const result = await generatePassage(spec, cfg(chat));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.status).toBe("approved");
    expect(result.passage.slug).toBe(spec.id); // forced, whatever the model wrote
    expect(result.passage.source).toBe("ai_generated");
    expect(result.generation.disagreements).toBe(0);
    expect(result.generation.usage.totalCost).toBeCloseTo(0.02);
    // The verifier never sees the answer key.
    const verifierInput = chat.calls.find((c) => c.model === "verifier")!.messages.find((m) => m.role === "user")!.content;
    expect(verifierInput).toContain(nightTrains.paragraphs[0].text);
    expect(verifierInput).not.toMatch(/"acceptedAnswers"|"answer"\s*:|"evidence"\s*:/);
  });

  it("repairs a reply with a misquoted evidence sentence", async () => {
    const broken = structuredClone(nightTrains);
    broken.questionGroups[0].items[0].evidence[0].quote = "a quote that is not in the text";
    const chat = fakeChat([JSON.stringify(broken), goodReply], correctAnswers);
    const result = await generatePassage(spec, cfg(chat));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.generation.generatorCalls).toBe(2);
    const repairPrompt = chat.calls[1].messages.at(-1)!.content;
    expect(repairPrompt).toMatch(/evidence quote not found/);
  });

  it("gives up after the repair budget", async () => {
    const chat = fakeChat(["not json", "still not json", "nope"], correctAnswers);
    const result = await generatePassage(spec, cfg(chat));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.generatorCalls).toBe(3);
    expect(result.usage.cost).toBeCloseTo(0.03);
  });

  it("sends a passage with one disagreement to review", async () => {
    const chat = fakeChat([goodReply], { ...correctAnswers, 2: { answer: "C", reason: "x" } });
    const result = await generatePassage(spec, cfg(chat));
    expect(result.ok && result.status).toBe("needs_review");
    if (!result.ok) return;
    expect(result.generation.flags[0]).toMatch(/^Q2: blind solver answered C/);
  });

  it("rejects a passage when the blind solver disagrees a lot", async () => {
    const wrong = { ...correctAnswers, 1: { answer: "A" }, 2: { answer: "A" }, 3: { answer: "A" }, 4: { answer: "A" } };
    const chat = fakeChat([goodReply], wrong);
    const result = await generatePassage(spec, cfg(chat));
    expect(result.ok && result.status).toBe("rejected");
  });

  it("rejects question groups that do not follow the plan", () => {
    const reordered = { ...nightTrains, questionGroups: [...nightTrains.questionGroups].reverse() };
    expect(checkCandidate(reordered, spec).problems.join()).toMatch(/Question groups must be/);
  });
});

describe("decideStatus", () => {
  it("flags vocabulary far from the target level", () => {
    const { status, flags } = decideStatus({ ...nightTrains, difficulty: 8.5 }, [], 5);
    expect(status).toBe("needs_review");
    expect(flags[0]).toMatch(/Vocabulary suggests band 5.0, target 8.5/);
  });
});

describe("extractJson", () => {
  it("handles fences and surrounding text", () => {
    expect(extractJson('Here you go:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('{"a":{"b":2}} trailing')).toEqual({ a: { b: 2 } });
    expect(() => extractJson("no json")).toThrow();
  });
});

describe("bankPlan", () => {
  const plan = bankPlan();
  it("has 60 unique passages, 6 per level from 4.0 to 8.5", () => {
    expect(plan).toHaveLength(60);
    expect(new Set(plan.map((p) => p.id)).size).toBe(60);
    for (const band of [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5]) expect(plan.filter((p) => p.targetBand === band)).toHaveLength(6);
  });
  it("covers all 14 question types, each at several levels", () => {
    const types = new Map<string, Set<number>>();
    for (const p of plan) for (const g of p.groups) types.set(g.type, (types.get(g.type) ?? new Set()).add(p.targetBand));
    expect(types.size).toBe(14);
    for (const [, bands] of types) expect(bands.size).toBeGreaterThanOrEqual(3);
  });
  it("keeps headings fewer than paragraphs", () => {
    for (const p of plan)
      for (const g of p.groups) if (g.type === "matching_headings") expect(g.count).toBeLessThan(p.paragraphs);
  });
});

describe("bankReport", () => {
  it("summarises statuses, agreement and cost", () => {
    const gen = (agree: boolean[], cost: number) => ({
      specId: "x",
      targetBand: 6,
      generatorModel: "g",
      verifierModel: "v",
      generatorCalls: 1,
      usage: { generator: usage, verifier: usage, totalCost: cost },
      verification: agree.map((a, i) => ({ number: i + 1, type: "short_answer" as const, verifierAnswer: "x", verifierReason: "", agrees: a })),
      disagreements: agree.filter((a) => !a).length,
      flags: [],
      generatedAt: "",
    });
    const r = bankReport([
      { status: "approved", source: "ai_generated", difficulty: 6, questionTypes: ["short_answer"], generation: gen([true, true], 0.05) },
      { status: "needs_review", source: "ai_generated", difficulty: 7, questionTypes: ["short_answer"], generation: gen([true, false], 0.07) },
      { status: "approved", source: "original", difficulty: 5.5, questionTypes: ["true_false_not_given"], generation: null },
    ]);
    expect(r.generated).toBe(2);
    expect(r.byStatus).toEqual({ approved: 1, needs_review: 1, rejected: 0 });
    expect(r.agreementRate).toBeCloseTo(0.75);
    expect(r.totalCost).toBeCloseTo(0.12);
    expect(r.approvedByBand).toEqual([
      [5.5, 1],
      [6, 1],
    ]);
  });
});
