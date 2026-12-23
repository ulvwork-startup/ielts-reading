import { expect, test } from "@playwright/test";
import { E2E_PASSWORD, signUp } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } });

test("sign up, sign out, sign in again (wrong password refused)", async ({ page }) => {
  await signUp(page, { name: "Deniz", email: "deniz@e2e.test", role: "student" });

  // Already signed in: sign-up and sign-in say so instead of silently switching accounts.
  await page.goto("/signup");
  await expect(page.getByTestId("signed-in-notice")).toContainText("Deniz");
  await expect(page.getByTestId("signed-in-notice")).toContainText("student account");

  // Sign out from the account menu: back to the sign-in page, and protected pages redirect there.
  await page.getByTestId("user-menu").locator("summary").click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByTestId("user-menu")).toHaveCount(0);
  await page.goto("/progress");
  await expect(page).toHaveURL(/\/login\?next=%2Fprogress/);

  // Signing up again with the same email points to sign-in.
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Deniz");
  await page.getByLabel("Email").fill("deniz@e2e.test");
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "already exists" })).toBeVisible();
  await page.getByRole("link", { name: "Go to sign in" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/progress");

  // A wrong password is refused with a message, and Show password reveals what was typed.
  await page.getByLabel("Email").fill("deniz@e2e.test");
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Email or password is wrong" })).toBeVisible();
  await page.getByLabel("Show password").check();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");

  // The right one signs in and returns to the page the learner was heading to.
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/progress$/);
  await expect(page.getByTestId("user-menu")).toContainText("Deniz");
});

test("a teacher account is not a learner: no placement, practice or progress, only classroom tools", async ({ page }) => {
  await signUp(page, { name: "Mr Aydin", email: "aydin@e2e.test", role: "teacher" });
  await expect(page).toHaveURL(/\/teach$/);

  // The navigation offers only the teacher's tools.
  const nav = page.getByLabel("Main");
  await expect(nav.getByRole("link", { name: "Classes" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Passages" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "My material" })).toBeVisible();
  for (const name of ["Today", "Practice", "Progress", "Words"]) await expect(nav.getByRole("link", { name })).toHaveCount(0);
  await expect(nav.getByText("More")).toHaveCount(0);

  // Learner pages send a teacher to their classes instead of starting placement or recording history.
  for (const path of ["/", "/today", "/placement", "/practice", "/progress", "/words", "/passages", "/mistakes", "/classes", "/library"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/teach$/);
  }
  await page.goto("/upload");
  await expect(page.getByRole("heading", { name: "My material" })).toBeVisible();
});

test("content review (answer keys) is closed to everyone but listed reviewers", async ({ browser }) => {
  const learner = await browser.newPage();
  await signUp(learner, { name: "Lale", email: "lale@e2e.test", role: "student" });
  await learner.goto("/review");
  await expect(learner.getByRole("heading", { name: "This page is not given." })).toBeVisible();
  await expect(learner.getByRole("heading", { name: "Content review" })).toHaveCount(0);
  await learner.getByTestId("user-menu").locator("summary").click();
  await expect(learner.getByRole("link", { name: "Content review" })).toHaveCount(0);

  // REVIEW_EMAILS lists reviewer@e2e.test in playwright.config.ts.
  const reviewer = await browser.newPage();
  await signUp(reviewer, { name: "Rana", email: "reviewer@e2e.test", role: "student" });
  await reviewer.getByTestId("user-menu").locator("summary").click();
  await reviewer.getByRole("link", { name: "Content review" }).click();
  await expect(reviewer.getByRole("heading", { name: "Content review" })).toBeVisible();
  await Promise.all([learner.context().close(), reviewer.context().close()]);
});
