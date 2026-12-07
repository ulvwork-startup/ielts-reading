/**
 * Checks the hand-written seed and the generated bank against the content contract and the
 * official IELTS format rules (docs/IELTS-SPEC.md). No database, no model calls.
 *   npm run content:audit            summary per rule
 *   npm run content:audit -- -v      every problem and warning
 * Exits 1 when a passage has a problem (warnings alone do not fail).
 */
import { loadBank } from "../src/content/bank";
import { SEED_PASSAGES } from "../src/content/seed";
import { standardsWarnings } from "../src/lib/content/standards";
import { validatePassage } from "../src/lib/content/validate";

const verbose = process.argv.includes("-v");
const passages = [...SEED_PASSAGES, ...loadBank().map((b) => b.passage)];

function tally(kind: string, check: (p: (typeof passages)[number]) => string[]) {
  const byRule = new Map<string, number>();
  let total = 0;
  const failing = new Set<string>();
  for (const p of passages) {
    for (const problem of check(p)) {
      total++;
      failing.add(p.slug);
      const rule = problem.replace(/^Q\d+ /, "").replace(/\d+(\.\d)?/g, "#").replace(/"[^"]*"/g, '"…"');
      byRule.set(rule, (byRule.get(rule) ?? 0) + 1);
      if (verbose) console.log(`${kind}: ${p.slug} (band ${p.difficulty}): ${problem}`);
    }
  }
  console.log(`${kind}s: ${total} in ${failing.size} of ${passages.length} passages`);
  for (const [rule, n] of [...byRule].sort((a, b) => b[1] - a[1])) console.log(`${String(n).padStart(4)}  ${rule}`);
  return total;
}

const problems = tally("problem", validatePassage);
tally("warning", standardsWarnings);
process.exit(problems > 0 ? 1 : 0);
