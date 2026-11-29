// Checks that the OpenRouter key and configured models work.
// Run: node --env-file=.env.local scripts/check-openrouter.mjs
// Never prints the API key.

const key = process.env.OPENROUTER_API_KEY?.trim();
if (!key) {
  console.error("FAIL: OPENROUTER_API_KEY is empty in .env.local");
  process.exit(1);
}

const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

// 1. Key validity + credit info (this call is free)
const keyRes = await fetch("https://openrouter.ai/api/v1/key", { headers });
if (!keyRes.ok) {
  console.error(`FAIL: key check returned HTTP ${keyRes.status} (401 = wrong key)`);
  process.exit(1);
}
const { data } = await keyRes.json();
console.log("OK: key is valid");
console.log(`    usage so far: $${data.usage ?? "?"} | limit: ${data.limit ?? "none"} | limit remaining: ${data.limit_remaining ?? "n/a"}`);
console.log(`    free tier account: ${data.is_free_tier}`);

// 2. One tiny request per configured model
const models = {
  DEV: process.env.OPENROUTER_MODEL_DEV,
  TUTOR: process.env.OPENROUTER_MODEL_TUTOR,
  CONTENT: process.env.OPENROUTER_MODEL_CONTENT,
};

let failed = false;
for (const [name, model] of Object.entries(models)) {
  if (!model) {
    console.log(`SKIP: OPENROUTER_MODEL_${name} is not set`);
    continue;
  }
  const t0 = Date.now();
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      max_tokens: 10,
      messages: [{ role: "user", content: "Reply with exactly: OK" }],
    }),
  });
  const ms = Date.now() - t0;
  if (!res.ok) {
    failed = true;
    const body = await res.text();
    console.log(`FAIL: ${name} (${model}) HTTP ${res.status}: ${body.slice(0, 200)}`);
    if (res.status === 402) console.log("      402 = not enough credits on the OpenRouter account");
    continue;
  }
  const json = await res.json();
  const reply = json.choices?.[0]?.message?.content?.trim();
  console.log(`OK: ${name} (${model}) replied "${reply}" in ${ms} ms`);
}

process.exit(failed ? 1 : 0);
