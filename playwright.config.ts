import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
// E2E runs against its own database so the learner's local data is never touched.
const E2E_DB = "file:data/e2e.db";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "edge",
      // Uses the Microsoft Edge that ships with Windows: no browser download needed (slow connection here).
      // Set PW_CHANNEL=chromium to use Playwright's own Chromium instead.
      use: { ...devices["Desktop Edge"], channel: process.env.PW_CHANNEL ?? "msedge" },
    },
  ],
  webServer: {
    // Fresh database every run (lessons store progress), seeded with the hand-written passages + the bank.
    command: `node -e "require('fs').rmSync('data/e2e.db',{force:true})" && npm run db:migrate && npm run db:seed && npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 300_000,
    reuseExistingServer: false,
    // TUTOR_MOCK: the AI tutor answers with a free, deterministic stand-in (no OpenRouter calls in tests).
    env: { DATABASE_URL: E2E_DB, TUTOR_MOCK: "1" },
  },
});
