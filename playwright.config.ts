import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
// E2E runs against its own database so the learner's local data is never touched.
const E2E_DB = "file:data/e2e.db";
// Uses the Microsoft Edge that ships with Windows: no browser download needed (slow connection here).
// Set PW_CHANNEL=chromium to use Playwright's own Chromium instead.
const browser = { ...devices["Desktop Edge"], channel: process.env.PW_CHANNEL ?? "msedge" };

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
    // Signs up the e2e learner once; the other specs start signed in as that learner.
    { name: "setup", testMatch: /auth\.setup\.ts/, use: browser },
    {
      name: "edge",
      dependencies: ["setup"],
      use: { ...browser, storageState: "e2e/.auth/learner.json" },
    },
  ],
  webServer: {
    // Fresh database every run (lessons store progress), seeded with the hand-written passages + the bank.
    command: `node -e "require('fs').rmSync('data/e2e.db',{force:true})" && npm run db:migrate && npm run db:seed && npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 300_000,
    reuseExistingServer: false,
    // TUTOR_MOCK / UPLOAD_MOCK: the AI tutor, the vision model and the question writer are free, deterministic
    // stand-ins (no OpenRouter calls in tests).
    // REVIEW_EMAILS: the one account allowed on /review (answer keys).
    // BETTER_AUTH_SECRET: a test-only value for the throwaway e2e database.
    env: { DATABASE_URL: E2E_DB, TUTOR_MOCK: "1", UPLOAD_MOCK: "1", REVIEW_EMAILS: "reviewer@e2e.test", BETTER_AUTH_SECRET: "e2e-only-secret-not-for-real-use-0123456789abcdef" },
  },
});
