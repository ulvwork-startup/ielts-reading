import { expect, test as setup } from "@playwright/test";
import { LEARNER_STATE, signUp } from "./helpers";

/** One learner account for all the single-learner specs (they used the fixed "local" user before Phase 10). */
setup("sign up the e2e learner", async ({ page }) => {
  await signUp(page, { name: "E2E Learner", email: "learner@e2e.test", role: "student" });
  await expect(page.getByTestId("user-menu")).toBeVisible();
  await page.context().storageState({ path: LEARNER_STATE });
});
