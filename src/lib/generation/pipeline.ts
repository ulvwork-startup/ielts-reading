import type { PassageStatus } from "../../db/schema";
import { DIFFICULTY_TOLERANCE, estimateDifficulty, lexicalProfile } from "../content/lexical";
import { itemMarks, PassageSchema, type Passage } from "../content/schema";
import { validatePassage } from "../content/validate";
import { describeResponse } from "../practice/display";
import { gradeItem } from "../practice/grading";
import { toPublicPassage } from "../practice/public";
import { addUsage, extractJson, ZERO_USAGE, type ChatFn, type ChatMessage } from "./openrouter";
import { generationMessages, repairMessages, verificationMessages } from "./prompts";
import type { GenerationRecord, ItemVerification, PassageSpec, Usage } from "./types";

export type PipelineConfig = {
  chat: ChatFn;
  generatorModel: string;
  verifierModel: string;
  /** Repair rounds after a failed validation (default 2). */
  maxRepairs?: number;
};

export type PipelineResult =
  | { ok: true; passage: Passage; status: PassageStatus; generation: GenerationRecord }
  | { ok: false; specId: string; reason: string; problems: string[]; usage: Usage; generatorCalls: number };

/** Parses a model reply into a passage and lists every contract violation. */
export function checkCandidate(raw: unknown, spec: PassageSpec): { passage?: Passage; problems: string[] } {
  if (typeof raw !== "object" || raw === null) return { problems: ["Reply is not a JSON object"] };
  // Fields we decide ourselves, whatever the model wrote.
  const forced = { ...(raw as Record<string, unknown>), slug: spec.id, track: "academic", source: "ai_generated", difficulty: spec.targetBand };
  const parsed = PassageSchema.safeParse(forced);
  if (!parsed.success) {
    return {
      problems: parsed.error.issues.slice(0, 25).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    };
  }
  const problems = validatePassage(parsed.data);
  const types = parsed.data.questionGroups.map((g) => g.type);
  const wanted = spec.groups.map((g) => g.type);
  if (types.join() !== wanted.join()) problems.push(`Question groups must be, in order: ${wanted.join(", ")}`);
  return { passage: parsed.data, problems };
}

const normalizeVerifierAnswer = (value: unknown): string | string[] | null => {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.map((v) => String(v).trim().toUpperCase());
  const s = String(value).trim();
  return /^not[\s_]given$/i.test(s) ? "NOT_GIVEN" : s;
};

/** Second model answers the questions WITHOUT seeing the key; we grade it with the normal grader. */
export async function verifyPassage(
  passage: Passage,
  chat: ChatFn,
  model: string,
): Promise<{ items: ItemVerification[]; usage: Usage }> {
  const messages = verificationMessages(toPublicPassage({ ...passage, wordCount: 0 }));
  let usage = ZERO_USAGE;
  let answers: Record<string, unknown> | null = null;
  for (let attempt = 0; attempt < 2 && !answers; attempt++) {
    const res = await chat({ model, messages, temperature: 0, maxTokens: 4000, json: true });
    usage = addUsage(usage, res.usage);
    try {
      const parsed = extractJson(res.content) as { answers?: Record<string, unknown> };
      answers = parsed.answers ?? null;
    } catch {
      answers = null;
    }
  }
  if (!answers) throw new Error("Verifier did not return parseable answers");

  const items: ItemVerification[] = [];
  for (const group of passage.questionGroups) {
    for (const item of group.items) {
      const raw = answers[String(item.number)];
      const entry = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : { answer: raw };
      const answer = normalizeVerifierAnswer(entry.answer);
      const { correct } = gradeItem(group, item, answer ?? undefined);
      items.push({
        number: item.number,
        type: group.type,
        verifierAnswer: answer,
        verifierReason: typeof entry.reason === "string" ? entry.reason.slice(0, 300) : "",
        agrees: correct,
      });
    }
  }
  return { items, usage };
}

/**
 * Auto-approve only when the blind solver agrees with every answer and the vocabulary fits the level.
 * A few disagreements go to human review; many mean the key is unreliable and the passage is rejected.
 */
export function decideStatus(
  passage: Passage,
  verification: ItemVerification[],
  estimatedDifficulty: number,
): { status: PassageStatus; flags: string[] } {
  const flags: string[] = [];
  const marksByNumber = new Map(passage.questionGroups.flatMap((g) => g.items.map((i) => [i.number, itemMarks(i)] as const)));
  const totalMarks = [...marksByNumber.values()].reduce((a, b) => a + b, 0);
  const disagreed = verification.filter((v) => !v.agrees);
  const disagreedMarks = disagreed.reduce((n, v) => n + (marksByNumber.get(v.number) ?? 1), 0);

  for (const v of disagreed) flags.push(`Q${v.number}: blind solver answered ${describeResponse(v.verifierAnswer)}`);
  const drift = Math.abs(estimatedDifficulty - passage.difficulty);
  if (drift > DIFFICULTY_TOLERANCE)
    flags.push(`Vocabulary suggests band ${estimatedDifficulty.toFixed(1)}, target ${passage.difficulty.toFixed(1)}`);

  if (disagreed.length > 3 || disagreedMarks / Math.max(1, totalMarks) > 0.2) return { status: "rejected", flags };
  return { status: flags.length === 0 ? "approved" : "needs_review", flags };
}

/** Full pipeline for one passage: generate → validate (with repairs) → blind verification → status. */
export async function generatePassage(spec: PassageSpec, cfg: PipelineConfig): Promise<PipelineResult> {
  const maxRepairs = cfg.maxRepairs ?? 2;
  let messages: ChatMessage[] = generationMessages(spec);
  let generatorUsage = ZERO_USAGE;
  let calls = 0;
  let problems: string[] = [];
  let passage: Passage | undefined;

  for (let round = 0; round <= maxRepairs; round++) {
    const res = await cfg.chat({
      model: cfg.generatorModel,
      messages,
      temperature: round === 0 ? 0.8 : 0.3,
      maxTokens: 12000,
      json: true,
    });
    calls++;
    generatorUsage = addUsage(generatorUsage, res.usage);
    let raw: unknown;
    try {
      raw = extractJson(res.content);
    } catch (err) {
      problems = [`Reply was not valid JSON: ${(err as Error).message}`];
      messages = repairMessages(messages, res.content.slice(0, 20000), problems);
      continue;
    }
    const checked = checkCandidate(raw, spec);
    problems = checked.problems;
    if (problems.length === 0 && checked.passage) {
      passage = checked.passage;
      break;
    }
    messages = repairMessages(messages, res.content, problems);
  }

  if (!passage) {
    return { ok: false, specId: spec.id, reason: "Failed validation after repairs", problems, usage: generatorUsage, generatorCalls: calls };
  }

  const { items, usage: verifierUsage } = await verifyPassage(passage, cfg.chat, cfg.verifierModel);
  const estimate = estimateDifficulty(lexicalProfile(passage.paragraphs.map((p) => p.text)));
  const { status, flags } = decideStatus(passage, items, estimate);

  return {
    ok: true,
    passage,
    status,
    generation: {
      specId: spec.id,
      targetBand: spec.targetBand,
      generatorModel: cfg.generatorModel,
      verifierModel: cfg.verifierModel,
      generatorCalls: calls,
      usage: { generator: generatorUsage, verifier: verifierUsage, totalCost: generatorUsage.cost + verifierUsage.cost },
      verification: items,
      disagreements: items.filter((i) => !i.agrees).length,
      flags,
      generatedAt: new Date().toISOString(),
    },
  };
}
