import { expect, test } from "@playwright/test";

// Signed-out visitor: no saved session.
test.use({ storageState: { cookies: [], origins: [] } });

test("signed-out visitors see the landing page; its buttons lead to sign-up", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Reading practice that learns from your mistakes.");
  await expect(page.getByRole("link", { name: "Create account" })).toBeVisible();

  await page.getByRole("link", { name: "Set up a class" }).click();
  await expect(page).toHaveURL(/\/signup\?role=teacher$/);
  await expect(page.getByRole("radio", { name: "Teacher" })).toBeChecked();

  await page.goto("/");
  await page.getByRole("link", { name: "Find your level" }).first().click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(page.getByRole("radio", { name: "Student" })).toBeChecked();

  // Other pages still send signed-out visitors to sign in.
  await page.goto("/progress");
  await expect(page).toHaveURL(/\/login\?next=%2Fprogress/);
});
