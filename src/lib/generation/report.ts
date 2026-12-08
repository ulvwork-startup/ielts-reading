import type { QuestionType } from "../content/schema";
import type { GenerationRecord } from "./types";

type BankRow = {
  status: "approved" | "needs_review" | "rejected";
  source: "original" | "ai_generated" | "uploaded";
  difficulty: number;
  questionTypes: QuestionType[];
  generation: GenerationRecord | null;
};

/** Summary of the generated bank: statuses, blind-verification agreement, coverage and cost. */
export function bankReport(rows: BankRow[]) {
  const generated = rows.filter((r) => r.source === "ai_generated" && r.generation);
  const records = generated.map((r) => r.generation!);
  const items = records.flatMap((g) => g.verification);
  const agreed = items.filter((i) => i.agrees).length;

  const byStatus = { approved: 0, needs_review: 0, rejected: 0 };
  for (const r of generated) byStatus[r.status]++;

  const live = rows.filter((r) => r.status === "approved");
  const byBand = new Map<number, number>();
  for (const r of live) byBand.set(r.difficulty, (byBand.get(r.difficulty) ?? 0) + 1);
  const byType = new Map<QuestionType, number>();
  for (const r of live) for (const t of r.questionTypes) byType.set(t, (byType.get(t) ?? 0) + 1);

  const totalCost = records.reduce((n, g) => n + g.usage.totalCost, 0);
  return {
    generated: generated.length,
    byStatus,
    /** Share of all generated questions the blind solver answered the same as the key. */
    agreementRate: items.length ? agreed / items.length : 0,
    questionsChecked: items.length,
    autoApprovedRate: generated.length ? byStatus.approved / generated.length : 0,
    totalCost,
    avgCostPerPassage: generated.length ? totalCost / generated.length : 0,
    approvedByBand: [...byBand.entries()].sort((a, b) => a[0] - b[0]),
    approvedByType: [...byType.entries()].sort((a, b) => b[1] - a[1]),
    repairsNeeded: records.filter((g) => g.generatorCalls > 1).length,
  };
}
