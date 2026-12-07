/**
 * Re-runs the blind answer-key check on bank passages whose question wording changed (git diff against HEAD).
 *   npx tsx scripts/reverify-bank.ts            dry run: lists the passages (no model calls, no cost)
 *   npx tsx scripts/reverify-bank.ts --run      calls OPENROUTER_MODEL_VERIFY once per passage (about $0.005 each)
 *   npx tsx scripts/reverify-bank.ts --run --all   every bank passage, not only the changed ones
 * Read-only: prints disagreements, never edits the bank. Env: .env.local (node --env-file or tsx loads it via the shell).
 */
import { execSync } from "node:child_process";
import { loadBank } from "../src/content/bank";
import { createOpenRouterChat } from "../src/lib/generation/openrouter";
import { verifyPassage } from "../src/lib/generation/pipeline";

const DEFAULT_VERIFIER = "google/gemini-3.8-flash";

function changedSlugs(): Set<string> {
  const out = execSync("git diff --name-only HEAD -- src/content/bank", { encoding: "utf8" });
  return new Set(
    out
      .split(/\r?\n/)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.split("/").pop()!.replace(/\.json$/, "")),
  );
}

async function main() {
  const run = process.argv.includes("--run");
  const all = process.argv.includes("--all");
  const changed = changedSlugs();
  const entries = loadBank().filter((b) => all || changed.has(b.passage.slug));
  const questions = entries.reduce((n, e) => n + e.passage.questionGroups.reduce((m, g) => m + g.items.length, 0), 0);
  console.log(`${entries.length} passages, ${questions} questions${run ? "" : " (dry run, add --run to call the model)"}`);
  if (!run) return;

  const model = process.env.OPENROUTER_MODEL_VERIFY ?? DEFAULT_VERIFIER;
  const chat = createOpenRouterChat();
  let checked = 0;
  let agreed = 0;
  let cost = 0;
  const failures: string[] = [];
  for (const e of entries) {
    try {
      const { items, usage } = await verifyPassage(e.passage, chat, model);
      cost += usage.cost ?? 0;
      checked += items.length;
      agreed += items.filter((i) => i.agrees).length;
      for (const i of items.filter((x) => !x.agrees))
        failures.push(`${e.passage.slug} Q${i.number} (${i.type}): solver said ${JSON.stringify(i.verifierAnswer)} — ${i.verifierReason}`);
      console.log(`${e.passage.slug}: ${items.filter((i) => i.agrees).length}/${items.length}`);
    } catch (err) {
      failures.push(`${e.passage.slug}: ${(err as Error).message}`);
      console.log(`${e.passage.slug}: ERROR ${(err as Error).message}`);
    }
  }
  console.log(`\nagreement: ${agreed}/${checked} (${checked ? ((agreed / checked) * 100).toFixed(1) : 0}%), cost $${cost.toFixed(4)}`);
  if (failures.length) console.log("\nDisagreements / errors:\n" + failures.join("\n"));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
