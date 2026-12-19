import { expect, test, type Browser, type Page } from "@playwright/test";
import { MOCK_READ } from "../src/lib/upload/models";
import { signUp } from "./helpers";

/**
 * Phase 11 (feature 30): own material. Runs with UPLOAD_MOCK=1 (playwright.config.ts): the vision model and the
 * question writer are free stand-ins that always "read" MOCK_READ. Checks both question paths, that the text is
 * stored exactly as the uploader approved it, that answers never reach the browser before submitting, that
 * nobody else can open the passage by any path, and that a teacher can assign their own upload to a class.
 */

test.use({ storageState: { cookies: [], origins: [] } });

/** A real 1×1 PNG (the server checks the file's bytes, not its name). */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function person(browser: Browser, baseURL: string, u: { name: string; email: string; role: "student" | "teacher" }) {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await signUp(page, u);
  return { context, page };
}

async function upload(page: Page, mode: "Write questions for me." | "I have the book's questions.") {
  await page.goto("/upload");
  await expect(page.getByTestId("upload-warning")).toContainText("sent to an AI model");
  await expect(page.getByTestId("upload-warning")).toContainText("responsible");
  await page.getByLabel("Photo or PDF of the passage").setInputFiles({ name: "page.png", mimeType: "image/png", buffer: PNG });
  await page.getByText(mode).click();
  const submit = page.getByRole("button", { name: "Upload and read" });
  await expect(submit).toBeDisabled(); // not before "I understand"
  await page.getByLabel("I understand").check();
  await submit.click();
  await expect(page).toHaveURL(/\/upload\/\d+$/);
  return Number(page.url().split("/").pop());
}

async function expectNotFound(page: Page, url: string, secrets: string[]) {
  await page.goto(url);
  await expect(page.getByText(/This page could not be found|Passage not found|not found/i).first()).toBeVisible();
  const body = await page.locator("body").innerText();
  for (const s of secrets) expect(body).not.toContain(s);
}

test("path 2: photo → checked text → generated questions (not verified) → private practice", async ({ browser }, testInfo) => {
  test.setTimeout(120_000);
  const baseURL = testInfo.project.use.baseURL!;
  const me = await person(browser, baseURL, { name: "Uma", email: "upload-uma@e2e.test", role: "student" });
  const page = me.page;
  const id = await upload(page, "Write questions for me.");

  // Side by side: the original file and the text that was read.
  await expect(page.getByRole("img", { name: "The page you uploaded" })).toBeVisible();
  const box = page.getByLabel("Passage text");
  await expect(box).toHaveValue(new RegExp(MOCK_READ.paragraphs[0].slice(0, 30)));
  await expect(page.getByTestId("paragraph-count")).toHaveText("4 paragraphs");
  // The uploader fixes a "reading mistake": the corrected wording is what gets stored, unchanged.
  const corrected = (await box.inputValue()).replace("lines of shrubs", "rows of  shrubs");
  await box.fill(corrected);
  await page.getByLabel("Title").fill("Hedgerows (Unit 4)");
  await page.getByRole("button", { name: "The text is correct" }).click();

  // Questions: generated, shown only as a count before practice (no answers in the page).
  await page.getByRole("button", { name: "Write questions" }).click();
  await expect(page.getByTestId("generated-summary")).toContainText("4 questions ready");
  const draftHtml = await page.content();
  expect(draftHtml).not.toContain("NOT_GIVEN");
  expect(draftHtml).not.toContain('"answer"');
  await page.getByRole("button", { name: "Publish and practise" }).click();
  await expect(page).toHaveURL(/\/passages\/own-[a-f0-9]+$/);
  const passageUrl = new URL(page.url()).pathname;

  await expect(page.getByTestId("questions-origin")).toContainText("Not verified");
  await expect(page.getByText("Own material").first()).toBeVisible();
  await expect(page.getByText("rows of  shrubs", { exact: false })).toBeVisible();
  // Answers and evidence are not in the page before submitting.
  const html = await page.content();
  expect(html).not.toContain("acceptedAnswers");
  expect(html).not.toContain('"evidence"');
  await page.locator('li[data-question="1"]').getByRole("radio", { name: "TRUE", exact: true }).click();
  await page.getByRole("button", { name: "Check answers" }).click();
  await page.getByRole("button", { name: /Submit with \d+ unanswered/ }).click();
  await expect(page.getByTestId("score")).toHaveText("1/4");

  // Listed as the owner's, ready.
  await page.goto("/upload");
  await expect(page.getByTestId("upload-list")).toContainText("Hedgerows (Unit 4)");

  // Someone else: no page, no original file, not in the library or passage lists.
  const other = await person(browser, baseURL, { name: "Otto", email: "upload-otto@e2e.test", role: "student" });
  await expectNotFound(other.page, passageUrl, ["Hedgerows", "shrubs"]);
  await expectNotFound(other.page, passageUrl.replace("/passages/", "/library/"), ["Hedgerows", "shrubs"]);
  await expectNotFound(other.page, `/upload/${id}`, ["Hedgerows", "shrubs"]);
  const original = await other.page.request.get(`/api/upload/${id}/original`);
  expect(original.status()).toBe(404);
  for (const list of ["/passages", "/library", "/upload"]) {
    await other.page.goto(list);
    expect(await other.page.locator("body").innerText()).not.toContain("Hedgerows");
  }
  // The owner's original file is gone after publishing.
  expect((await page.request.get(`/api/upload/${id}/original`)).status()).toBe(404);
  // Not signed in: the upload API refuses.
  const anon = await browser.newContext({ baseURL });
  expect((await anon.request.post("/api/upload", { multipart: { questions: "own", file: { name: "p.png", mimeType: "image/png", buffer: PNG } } })).status()).toBe(401);
  await Promise.all([me.context.close(), other.context.close(), anon.close()]);
});

test("path 1: the book's questions are read, checked by the uploader and kept as entered", async ({ browser }, testInfo) => {
  test.setTimeout(120_000);
  const baseURL = testInfo.project.use.baseURL!;
  const me = await person(browser, baseURL, { name: "Bea", email: "upload-bea@e2e.test", role: "student" });
  const page = me.page;
  await upload(page, "I have the book's questions.");
  await page.getByRole("button", { name: "The text is correct" }).click();

  // Three questions read from the "photo"; the uploader corrects one answer and adds an evidence-free question.
  await expect(page.getByTestId("own-question")).toHaveCount(3);
  await page.getByTestId("own-question").nth(1).getByLabel("Answer", { exact: true }).fill("NOT GIVEN");
  await page.getByRole("button", { name: "Add a question" }).click();
  const added = page.getByTestId("own-question").nth(3);
  await added.getByLabel("Type").selectOption("paragraph");
  await added.getByLabel("Statement").fill("a description of volunteers working by hand");
  await added.getByLabel("Answer", { exact: true }).fill("D");
  await page.getByRole("button", { name: "Save questions" }).click();
  await expect(page.getByRole("button", { name: "Publish and practise" })).toBeVisible();
  await page.getByRole("button", { name: "Publish and practise" }).click();
  await expect(page).toHaveURL(/\/passages\/own-[a-f0-9]+$/);
  await expect(page.getByTestId("questions-origin")).toContainText("Your own questions");

  await page.locator('li[data-question="2"]').getByRole("radio", { name: "NOT GIVEN", exact: true }).click();
  const why = page.getByRole("textbox", { name: "Why is question 2 NOT GIVEN?" });
  if (await why.isVisible()) await why.fill("The text never mentions a fine.");
  await page.getByRole("combobox", { name: "Question 4", exact: true }).selectOption("D");
  await page.getByRole("button", { name: "Check answers" }).click();
  await page.getByRole("button", { name: /Submit with \d+ unanswered/ }).click();
  await expect(page.getByTestId("score")).toHaveText("2/4");
  await me.context.close();
});

test("a teacher assigns their own upload as a class reading", async ({ browser }, testInfo) => {
  test.setTimeout(150_000);
  const baseURL = testInfo.project.use.baseURL!;
  const teacher = await person(browser, baseURL, { name: "Mr Demir", email: "upload-demir@e2e.test", role: "teacher" });
  await upload(teacher.page, "I have the book's questions.");
  await teacher.page.getByLabel("Title").fill("Handout: hedgerows");
  await teacher.page.getByRole("button", { name: "The text is correct" }).click();
  await teacher.page.getByRole("button", { name: "Publish for my classes" }).click();
  await expect(teacher.page.getByRole("link", { name: "Go to my classes" })).toBeVisible();

  await teacher.page.goto("/teach");
  await teacher.page.getByLabel("New class name").fill("Friday C1");
  await teacher.page.getByRole("button", { name: "Create class" }).click();
  const code = (await teacher.page.getByTestId("class-code").textContent())!.trim();

  const student = await person(browser, baseURL, { name: "Sena", email: "upload-sena@e2e.test", role: "student" });
  await student.page.goto("/classes");
  await student.page.getByLabel("Class code").fill(code);
  await student.page.getByRole("button", { name: "Join" }).click();
  await expect(student.page.getByRole("status")).toContainText("You joined Friday C1");

  await teacher.page.getByRole("link", { name: "Start a reading" }).click();
  await teacher.page.getByRole("combobox", { name: "Band" }).selectOption("own");
  await teacher.page.getByRole("radiogroup", { name: "Passage" }).getByText("Handout: hedgerows").click();
  await expect(teacher.page.getByTestId("chosen-passage")).toContainText("Own material");
  await teacher.page.getByRole("button", { name: "Start reading for the class" }).click();
  await expect(teacher.page.getByText("Own material ·")).toBeVisible();

  await student.page.goto("/classes");
  await student.page.getByRole("link", { name: "Start reading" }).click();
  await expect(student.page.getByText(MOCK_READ.paragraphs[2].slice(0, 40))).toBeVisible();
  // A student outside the class still cannot open it.
  const outsider = await person(browser, baseURL, { name: "Oya", email: "upload-oya@e2e.test", role: "student" });
  await outsider.page.goto("/upload");
  expect(await outsider.page.locator("body").innerText()).not.toContain("Handout: hedgerows");
  await Promise.all([teacher.context.close(), student.context.close(), outsider.context.close()]);
});
