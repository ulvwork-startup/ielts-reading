import { expect, test, type Browser } from "@playwright/test";
import { SEED_PASSAGES } from "../src/content/seed";
import { signUp } from "./helpers";

/**
 * Phase 13 (features 34–36): the teacher's Passages tab (whole text, questions, answer key; hidden while another
 * teacher's class is doing the passage), file mode (a file kept as it is, graded from a typed answer key) and profiles.
 */

test.use({ storageState: { cookies: [], origins: [] } });

const passage = SEED_PASSAGES[0];

async function person(browser: Browser, baseURL: string, u: { name: string; email: string; role: "student" | "teacher" }) {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await signUp(page, u);
  return { context, page };
}

test("teacher Passages tab, file mode and profiles", async ({ browser }, testInfo) => {
  test.setTimeout(180_000);
  const baseURL = testInfo.project.use.baseURL!;
  const teacher = await person(browser, baseURL, { name: "Ms Ozturk", email: "tools-ozturk@e2e.test", role: "teacher" });
  const other = await person(browser, baseURL, { name: "Mr Demir", email: "tools-demir@e2e.test", role: "teacher" });
  const student = await person(browser, baseURL, { name: "Nar", email: "tools-nar@e2e.test", role: "student" });
  const t = teacher.page;

  // --- Passages tab (feature 34) ---
  await t.getByLabel("Main").getByRole("link", { name: "Passages" }).click();
  await expect(t).toHaveURL(/\/teach\/passages$/);
  await t.getByPlaceholder("Title or topic").fill(passage.title);
  await t.getByTestId("teacher-passages").getByRole("link", { name: new RegExp(passage.title) }).click();
  await expect(t.getByRole("heading", { name: passage.title })).toBeVisible();
  await expect(t.getByTestId("answer-key").first()).toContainText("Answer:");

  // Create a class and set this passage as homework from the passage page (it arrives selected).
  await t.goto("/teach");
  await t.getByLabel("New class name").fill("Group P");
  await t.getByRole("button", { name: "Create class" }).click();
  await expect(t.getByRole("heading", { name: "Group P" })).toBeVisible();
  const code = (await t.getByTestId("class-code").textContent())!.trim();
  const classUrl = t.url();
  await t.goto(`/teach/passages/${passage.slug}`);
  await t.getByRole("link", { name: "Set as homework" }).click();
  await expect(t.getByTestId("chosen-passage")).toContainText(passage.title);
  await t.getByRole("button", { name: "Set homework" }).click();
  await expect(t).toHaveURL(/homework=/);

  // While that homework is open, another teacher sees the questions but not the key.
  await other.page.goto(`/teach/passages/${passage.slug}`);
  await expect(other.page.getByTestId("key-locked")).toBeVisible();
  await expect(other.page.getByTestId("answer-key")).toHaveCount(0);
  await t.goto(`/teach/passages/${passage.slug}`);
  await expect(t.getByTestId("answer-key").first()).toBeVisible(); // the class's own teacher still sees it

  // --- File mode (feature 35): an image kept as it is, with a typed key ---
  const shot = await t.screenshot({ clip: { x: 0, y: 0, width: 400, height: 300 } });
  await t.goto("/upload");
  await t.getByTestId("keep-file").check();
  await t.getByPlaceholder("e.g. Cambridge 18, Test 2, Passage 1").fill("Workbook page 12");
  await t.locator("#upload-file").setInputFiles({ name: "page.png", mimeType: "image/png", buffer: shot });
  await t.getByText("I understand").click();
  await t.getByRole("button", { name: "Upload file" }).click();
  await expect(t).toHaveURL(/\/upload\/\d+$/);
  await expect(t.getByTestId("file-image")).toBeVisible();
  for (const n of [5, 4, 3]) await t.getByRole("button", { name: `Remove question ${n}` }).click();
  await t.getByLabel("Question 1 answer").selectOption("TRUE");
  await t.getByLabel("Question 2 type").selectOption("choice");
  await t.getByLabel("Question 2 answer").selectOption("C");
  await t.getByRole("button", { name: "Publish for my classes" }).click();
  await expect(t.getByRole("link", { name: "Go to my classes" })).toBeVisible();

  // The student joins and does it as homework: sees the file, answers on the sheet, gets marked.
  const s = student.page;
  await s.goto("/classes");
  await s.getByPlaceholder("E.G. K7M2QX").fill(code);
  await s.getByRole("button", { name: "Join" }).click();
  await t.goto(`${classUrl}/start?mode=homework`);
  await t.getByRole("combobox", { name: "Band" }).selectOption("own");
  await t.getByText("Workbook page 12").click();
  await t.getByRole("button", { name: "Set homework" }).click();
  await expect(t).toHaveURL(/homework=/);

  await s.goto("/classes");
  await s.locator("li, div").filter({ hasText: "Workbook page 12" }).getByRole("link", { name: "Open homework" }).first().click();
  await s.getByRole("button", { name: "Start now" }).click();
  await expect(s.getByTestId("file-image")).toBeVisible();
  await expect(s.getByTestId("questions-origin")).toContainText("Answer sheet");
  // The file is not served to someone outside the class.
  const slug = await s.evaluate(() => document.querySelector<HTMLImageElement>("[data-testid=file-image]")!.src.split("/").pop()!);
  expect((await other.page.request.get(`/api/passage-file/${slug}`)).status()).toBe(404);
  await s.getByRole("radio", { name: "TRUE" }).click();
  await s.getByRole("radio", { name: "B", exact: true }).click();
  await s.getByRole("button", { name: /Check answers|Submit/ }).click();
  await expect(s.getByTestId("score")).toHaveText("1/2");

  // --- Profiles (feature 36) ---
  await t.goto("/profile");
  await t.getByLabel("About you").fill("IELTS teacher for six years.");
  await t.getByLabel("School or institution").fill("Baku English Centre");
  await t.getByRole("button", { name: "Save profile" }).click();
  await expect(t.getByText("Saved.")).toBeVisible();
  await s.goto("/classes");
  await s.getByRole("link", { name: /Teacher: Ms Ozturk/ }).click();
  await expect(s.getByTestId("profile")).toContainText("IELTS teacher for six years.");
  await expect(s.getByTestId("profile")).toContainText("Baku English Centre");
  // Another teacher, who shares no class with the student, cannot open the student's profile.
  const studentId = await s.evaluate(async () => (await (await fetch("/api/auth/get-session")).json()).user.id as string);
  await other.page.goto(`/profile/${studentId}`);
  await expect(other.page.getByRole("heading", { name: "This page is not given." })).toBeVisible();

  for (const c of [teacher, other, student]) await c.context.close();
});
