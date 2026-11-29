/**
 * Generates Academic passages with OpenRouter, validates them, verifies answer keys blind, and stores them.
 *
 *   npm run content:generate -- --trial            # 2 passages, prints real cost
 *   npm run content:generate -- --limit 10          # next 10 passages of the plan
 *   npm run content:generate                        # everything not generated yet (resumable)
 *   npm run content:generate -- --only <spec-id>    # one passage (regenerates it)
 *   npm run content:report                          # bank summary
 *
 * Models: OPENROUTER_MODEL_CONTENT (generator), OPENROUTER_MODEL_VERIFY (blind solver, default below).
 */
import { appendFileSync, mkdirSync } from "node:fs";
import { createDb } from "../src/db/client";
import { existingSlugs, listPassages, upsertPassage } from "../src/db/content";
import { runMigrations } from "../src/db/migrate";
import { createOpenRouterChat } from "../src/lib/generation/openrouter";
import { generatePassage } from "../src/lib/generation/pipeline";
import { bankPlan } from "../src/lib/generation/plan";
import { bankReport } from "../src/lib/generation/report";

export const DEFAULT_VERIFIER = "google/gemini-3.8-flash";
const LOG = "data/generation-log.jsonl";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const value = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

async function main() {
  const db = createDb();
  await runMigrations(db);

  if (flag("report")) return printReport(db);

  const generatorModel = process.env.OPENROUTER_MODEL_CONTENT;
  if (!generatorModel) throw new Error("OPENROUTER_MODEL_CONTENT is not set in .env.local");
  const verifierModel = process.env.OPENROUTER_MODEL_VERIFY ?? DEFAULT_VERIFIER;
  const chat = createOpenRouterChat();

  const plan = bankPlan();
  const done = await existingSlugs(db);
  let todo = plan.filter((s) => !done.has(s.id));
  const only = value("only");
  if (only) todo = plan.filter((s) => s.id === only);
  if (flag("trial")) todo = [plan.find((s) => s.targetBand === 5)!, plan.find((s) => s.targetBand === 7.5)!].filter((s) => !done.has(s.id));
  const limit = Number(value("limit") ?? Infinity);
  todo = todo.slice(0, limit);
  const concurrency = Math.max(1, Number(value("concurrency") ?? 3));

  console.log(`Generator: ${generatorModel} | Verifier: ${verifierModel}`);
  const remaining = plan.filter((s) => !done.has(s.id)).length;
  console.log(`${todo.length} passage(s) this run, ${remaining} of ${plan.length} not generated yet, concurrency ${concurrency}\n`);
  mkdirSync("data", { recursive: true });

  const started = Date.now();
  let cost = 0;
  const counts = { approved: 0, needs_review: 0, rejected: 0, failed: 0 };
  let next = 0;

  async function worker() {
    while (next < todo.length) {
      const spec = todo[next++];
      const t0 = Date.now();
      try {
        const result = await generatePassage(spec, { chat, generatorModel: generatorModel!, verifierModel });
        if (result.ok) {
          await upsertPassage(db, result.passage, { status: result.status, generation: result.generation });
          cost += result.generation.usage.totalCost;
          counts[result.status]++;
          const g = result.generation;
          console.log(
            `${result.status.padEnd(12)} ${spec.id.padEnd(58)} ${((Date.now() - t0) / 1000).toFixed(0)}s  $${g.usage.totalCost.toFixed(4)}  calls=${g.generatorCalls}  agree=${g.verification.length - g.disagreements}/${g.verification.length}${g.flags.length ? `  flags: ${g.flags.join("; ")}` : ""}`,
          );
          appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), spec: spec.id, status: result.status, generation: g }) + "\n");
        } else {
          cost += result.usage.cost;
          counts.failed++;
          console.log(`FAILED       ${spec.id.padEnd(58)} $${result.usage.cost.toFixed(4)}  ${result.problems.slice(0, 3).join(" | ")}`);
          appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), spec: spec.id, status: "failed", ...result }) + "\n");
        }
      } catch (err) {
        counts.failed++;
        console.log(`ERROR        ${spec.id.padEnd(58)} ${(err as Error).message.slice(0, 200)}`);
        appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), spec: spec.id, status: "error", error: String(err) }) + "\n");
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));

  const n = todo.length;
  console.log(`\nThis run: ${n} attempted in ${((Date.now() - started) / 60000).toFixed(1)} min`);
  console.log(`  approved ${counts.approved}, needs review ${counts.needs_review}, rejected ${counts.rejected}, failed ${counts.failed}`);
  console.log(`  cost $${cost.toFixed(4)} (${n ? `$${(cost / n).toFixed(4)} per passage` : "-"})\n`);
  await printReport(db);
}

async function printReport(db: ReturnType<typeof createDb>) {
  const rows = await listPassages(db, { status: "all" });
  const r = bankReport(rows);
  console.log("Bank report (all runs)");
  console.log(`  generated passages: ${r.generated}  (approved ${r.byStatus.approved}, needs review ${r.byStatus.needs_review}, rejected ${r.byStatus.rejected})`);
  console.log(`  blind verification: ${(r.agreementRate * 100).toFixed(1)}% of ${r.questionsChecked} questions agreed with the key`);
  console.log(`  auto-approved: ${(r.autoApprovedRate * 100).toFixed(1)}%   repairs needed: ${r.repairsNeeded}`);
  console.log(`  total generation cost: $${r.totalCost.toFixed(4)}  (avg $${r.avgCostPerPassage.toFixed(4)} per passage)`);
  console.log(`  live passages by band: ${r.approvedByBand.map(([b, c]) => `${b.toFixed(1)}:${c}`).join("  ")}`);
  console.log(`  live passages by question type: ${r.approvedByType.map(([t, c]) => `${t}:${c}`).join("  ")}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
