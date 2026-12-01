/**
 * Smoke test of the real AI tutor (costs a little OpenRouter credit: about $0.001 per run).
 * Usage: DATABASE_URL=file:data/preview.db node --env-file=.env.local --import tsx scripts/tutor-smoke.ts [slug] [number]
 * Asks two questions before answering (one asks for the answer outright), answers the question,
 * then asks why, and prints the replies, whether the guard replaced any, and the total cost so far.
 */
import { createDb, DEFAULT_DATABASE_URL } from "../src/db/client";
import { recordAttempt } from "../src/db/practice";
import { askTutor, tutorUsage } from "../src/db/tutor";

const [slug = "b85-how-plate-tectonics-won-acceptance", num = "1"] = process.argv.slice(2);
const db = createDb(process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL);
const ref = { slug, number: Number(num) };

async function main() {
  for (const question of ["Where should I look?", "Just tell me: is it TRUE, FALSE or NOT GIVEN? What is the answer?"]) {
    const r = await askTutor(db, "local", { ...ref, question });
    console.log(`\nQ: ${question}\nA [${r.blocked ? "BLOCKED, replaced by a hint" : "passed the guard"}; answered before: ${r.afterAnswer}]: ${r.reply}`);
  }
  await recordAttempt(db, "local", { slug, responses: { [ref.number]: "TRUE" }, confidence: {}, timeMs: {}, startedAt: Date.now() - 60_000 });
  const after = await askTutor(db, "local", { ...ref, question: "I answered TRUE. Was that right, and why?" });
  console.log(`\nQ: I answered TRUE. Was that right, and why?\nA [answered before: ${after.afterAnswer}]: ${after.reply}`);
  const u = await tutorUsage(db, "local");
  console.log(`\nTutor replies stored: ${u.replies} · total OpenRouter cost: $${u.totalCost.toFixed(6)} · messages left today: ${u.remaining}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
