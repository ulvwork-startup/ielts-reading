import { expect, test, type Page } from "@playwright/test";
import { CORE_LESSONS, LESSON_ORDER, LESSONS, typeSlug } from "../src/lib/lessons/content";
import type { QuestionType } from "../src/lib/content/schema";
import { answerItem, currentGroup } from "./helpers";

test.describe.configure({ mode: "serial" });

/** Worked example → guided (item by item, using a hint once) → independent with full marks. */
async function completeLesson(page: Page, type: QuestionType) {
  await page.goto(`/lessons/${typeSlug(type)}`);
  await expect(page.getByRole("heading", { level: 1, name: LESSONS[type].title })).toBeVisible();

  // 1. Worked example: steps are shown with the evidence highlighted.
  // (A lesson resumes at the learner's stage, so open the example explicitly.)
  await page.getByRole("button", { name: /1\. Worked example/ }).click();
  await expect(page.getByTestId("worked-steps")).toContainText("Answer");
  await page.getByRole("button", { name: /start guided practice/ }).click();

  // 2. Guided practice.
  const guided = await currentGroup(page);
  const first = guided.items[0].number;
  await page.locator(`li[data-question="${first}"]`).getByRole("button", { name: "Hint" }).click();
  await expect(page.getByTestId(`hint-${first}`)).toBeVisible();
  for (const item of guided.items) {
    await answerItem(page, guided, item);
    await page.getByRole("button", { name: `Check ${item.number}`, exact: true }).click();
    await expect(page.getByTestId(`feedback-${item.number}`)).toContainText("Correct");
  }
  await page.getByRole("button", { name: "Start independent practice" }).click();

  // 3. Independent practice: no hints, all answers checked together.
  await expect(page.getByText("No hints this time")).toBeVisible();
  const independent = await currentGroup(page);
  expect(independent.slug).not.toBe(guided.slug);
  await expect(page.getByRole("button", { name: "Hint", exact: true })).toHaveCount(0);
  for (const item of independent.items) await answerItem(page, independent, item);
  await page.getByRole("button", { name: "Check answers" }).click();
  await expect(page.getByTestId("lesson-passed")).toBeVisible();
  await page.getByRole("button", { name: "Back to lessons" }).click();
  await expect(page).toHaveURL(/\/lessons$/);
  await expect(page.getByTestId(`lesson-${type}`)).toContainText("Passed");
}

test("mixed practice is locked before the core lessons", async ({ page }) => {
  await page.goto("/practice/mixed");
  await expect(page.getByTestId("mixed-locked")).toBeVisible();
});

test("NOT GIVEN needs a justification and gets targeted feedback", async ({ page }) => {
  await page.goto(`/lessons/${typeSlug("true_false_not_given")}`);
  await page.getByRole("button", { name: /start guided practice/ }).click();
  const g = await currentGroup(page);
  // Pick an item whose answer is NOT NOT_GIVEN, answer NOT GIVEN anyway.
  const item = g.items.find((i) => "answer" in i && i.answer !== "NOT_GIVEN")!;
  const n = item.number;
  await page.locator(`li[data-question="${n}"]`).getByRole("radio", { name: "NOT GIVEN", exact: true }).click();
  await page.getByRole("button", { name: `Check ${n}`, exact: true }).click();
  await expect(page.getByText("Explain why it is NOT GIVEN first.")).toBeVisible();
  await page.getByRole("textbox", { name: `Why is question ${n} NOT GIVEN?` }).fill("I could not find this anywhere in the text.");
  await page.getByRole("button", { name: `Check ${n}`, exact: true }).click();
  await expect(page.getByTestId(`feedback-${n}`)).toContainText("Incorrect");
  // FALSE → "contradicts it … not NOT GIVEN"; TRUE → "confirm this … paraphrase".
  const expected = (item as { answer: string }).answer === "FALSE" ? "not NOT GIVEN" : "paraphrase";
  await expect(page.locator(`li[data-question="${n}"]`).getByTestId("judgement-feedback")).toContainText(expected);
});

// Every one of the 14 lessons is completed end to end (core lessons first, as in LESSON_ORDER).
for (const type of LESSON_ORDER) {
  test(`completes the "${LESSONS[type].title}" lesson end to end`, async ({ page }) => {
    await completeLesson(page, type);
  });
}

test("all 14 lessons show as passed", async ({ page }) => {
  await page.goto("/lessons");
  for (const type of LESSON_ORDER) await expect(page.getByTestId(`lesson-${type}`)).toContainText("Passed");
});

test("mixed practice unlocks after the core lessons and mixes types", async ({ page }) => {
  await page.goto("/lessons");
  await expect(page.getByTestId("mixed-card")).toContainText("Start mixed practice");
  await page.getByRole("link", { name: "Start mixed practice" }).click();

  const types: string[] = [];
  for (let round = 1; round <= 4; round++) {
    await expect(page.getByText(`Round ${round} of 4`)).toBeVisible();
    const g = await currentGroup(page);
    types.push(g.type);
    for (const item of g.items) await answerItem(page, g, item);
    await page.getByRole("button", { name: "Check answers" }).click();
    await expect(page.getByTestId("round-score")).toBeVisible();
    await page.getByRole("button", { name: "Next round" }).click();
  }
  for (let i = 1; i < types.length; i++) expect(types[i]).not.toBe(types[i - 1]);
  await expect(page.getByTestId("mixed-summary")).toContainText("Session complete");
  expect(types.length).toBe(4);
  expect(new Set(types).size).toBeGreaterThanOrEqual(2);
  expect(CORE_LESSONS.length).toBe(6);
});
