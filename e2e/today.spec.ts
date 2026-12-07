import { expect, test, type Page } from "@playwright/test";
import type { QuestionGroup, QuestionItem } from "../src/lib/content/schema";
import { ALL_PASSAGES, answerItem, currentGroup } from "./helpers";

// Runs after placement.spec (alphabetical order): the e2e learner is placed and has answer history.
test.describe.configure({ mode: "serial" });

const SHOTS = "test-results/screens";

/** Keys that must never appear in what the browser receives before answering. */
async function expectNoAnswerLeak(page: Page) {
  const html = await page.evaluate(() => fetch("/today").then((r) => r.text()));
  expect(html).not.toContain("acceptedAnswers");
  expect(html).not.toMatch(/\\?"answer\\?":/);
  expect(html).not.toMatch(/\\?"evidence\\?":\[\{/);
}

/** Enters a wrong answer for one item through the real UI. */
async function answerWrong(page: Page, group: QuestionGroup, item: QuestionItem) {
  const n = item.number;
  const li = page.locator(`li[data-question="${n}"]`);
  switch (group.type) {
    case "true_false_not_given":
    case "yes_no_not_given": {
      const answer = (item as { answer: string }).answer.replace("_", " ");
      const options = group.type === "true_false_not_given" ? ["TRUE", "FALSE"] : ["YES", "NO"];
      await li.getByRole("radio", { name: options.find((o) => o !== answer)!, exact: true }).click();
      return;
    }
    case "multiple_choice": {
      const mc = item as Extract<QuestionGroup, { type: "multiple_choice" }>["items"][number];
      const wrong = mc.options.filter((o) => !mc.answer.includes(o.key)).slice(0, mc.answer.length);
      for (const o of wrong) await li.getByRole(mc.answer.length > 1 ? "checkbox" : "radio", { name: o.text }).click();
      return;
    }
    case "matching_information":
    case "matching_headings":
    case "matching_features":
    case "matching_sentence_endings": {
      const select = page.getByRole("combobox", { name: `Question ${n}`, exact: true });
      const values = await select.locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
      await select.selectOption(values.find((v) => v !== (item as { answer: string }).answer)!);
      return;
    }
    default: {
      const box = page.getByRole("textbox", { name: `Question ${n}`, exact: true });
      if (await box.count()) await box.fill("zzzz");
      else await page.getByRole("combobox", { name: `Question ${n}`, exact: true }).selectOption({ index: 1 });
    }
  }
}

const stage = (page: Page) => page.getByTestId("coach-session");

test("home button starts one coached session with a diagnosed focus and its reason", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("home-start")).toContainText("about 20–25 minutes");
  await page.getByRole("button", { name: "Start today's session" }).click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(stage(page)).toHaveAttribute("data-stage", "diagnose");
  await expect(page.getByTestId("coach-target")).toContainText("Focus:");
  await expect(page.getByTestId("coach-reason")).toHaveText(/^You (got|confused|have)/);
  await expect(page.getByRole("list", { name: "Session steps" })).toContainText("Targeted practice");
  await page.screenshot({ path: `${SHOTS}/30-today-diagnose.png`, fullPage: true });
  await expectNoAnswerLeak(page);

  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(stage(page)).toHaveAttribute("data-stage", /teach|practice/);
  if ((await stage(page).getAttribute("data-stage")) === "teach") {
    await expect(page.getByTestId("teach")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/31-today-teach.png`, fullPage: true });
    await page.getByRole("button", { name: /start targeted practice/ }).click();
  }
  await expect(stage(page)).toHaveAttribute("data-stage", "practice");
});

test("targeted practice: explaining a wrong answer is optional; a reload resumes; sets adapt", async ({ page }) => {
  await page.goto("/today");
  const practice = page.getByTestId("practice");
  await expect(practice).toHaveAttribute("data-round", "1");
  const target = await page.getByTestId("coach-target").getAttribute("data-type");
  await expectNoAnswerLeak(page);

  let group = await currentGroup(page);
  expect(group.type).toBe(target);
  const [first, ...rest] = group.items;
  await answerWrong(page, group, first);
  await page.getByRole("button", { name: `Check ${first.number}`, exact: true }).click();
  await expect(page.getByTestId(`feedback-${first.number}`)).toContainText(/Incorrect|marks/);
  // The explanation is optional: the tutor is there at once, and the explanation can still be saved.
  await expect(page.getByTestId(`tutor-${first.number}`)).toBeVisible();
  await page.getByRole("textbox", { name: `Explain question ${first.number}` }).fill("The text said something different from my answer.");
  await page.getByRole("button", { name: "Save my explanation" }).click();
  await expect(page.getByTestId(`tutor-${first.number}`)).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/32-today-practice.png`, fullPage: true });

  // Reload in the middle of the set: the checked answer is still there.
  await page.reload();
  await expect(page.getByTestId("practice")).toHaveAttribute("data-round", "1");
  await expect(page.getByTestId(`feedback-${first.number}`)).toBeVisible();

  const band1 = Number(await page.getByTestId("practice").getAttribute("data-band"));
  for (const item of rest) {
    await answerItem(page, group, item);
    await page.getByRole("button", { name: `Check ${item.number}`, exact: true }).click();
    await expect(page.getByTestId(`feedback-${item.number}`)).toBeVisible();
  }
  const done = page.getByTestId("round-done");
  await expect(done).toBeVisible();
  // The explanation saved before the reload still counts: the tutor stays open for that item.
  await expect(page.getByTestId(`tutor-${first.number}`)).toBeVisible();
  await done.getByRole("button", { name: "Continue" }).click();

  // Set 2 (if the bank has another set of this type): all right.
  if ((await stage(page).getAttribute("data-stage")) === "practice") {
    await expect(page.getByTestId("practice")).toHaveAttribute("data-round", "2");
    const band2 = Number(await page.getByTestId("practice").getAttribute("data-band"));
    expect(Math.abs(band2 - band1)).toBeLessThanOrEqual(1);
    group = await currentGroup(page);
    for (const item of group.items) {
      await answerItem(page, group, item);
      await page.getByRole("button", { name: `Check ${item.number}`, exact: true }).click();
      await expect(page.getByTestId(`feedback-${item.number}`)).toBeVisible();
    }
    await page.getByTestId("round-done").getByRole("button", { name: "Continue" }).click();
  }
  await expect(stage(page)).toHaveAttribute("data-stage", "transfer");
});

test("timed transfer passage with the target type, then review and an honest summary", async ({ page }) => {
  await page.goto("/today");
  const timed = page.getByTestId("timed");
  await expect(timed).toBeVisible();
  await expect(page.getByLabel("Time elapsed")).toContainText("/ 20:00");
  await expectNoAnswerLeak(page);
  // The transfer passage is a test: the tutor opens only after submitting.
  await expect(page.locator('[data-testid^="tutor-"]')).toHaveCount(0);
  const slug = (await timed.getAttribute("data-passage"))!;
  const passage = ALL_PASSAGES.find((p) => p.slug === slug)!;
  const target = await page.getByTestId("coach-target").getAttribute("data-type");
  expect(passage.questionGroups.some((g) => g.type === target)).toBe(true);
  for (const g of passage.questionGroups) for (const item of g.items) await answerItem(page, g, item);
  await page.getByRole("button", { name: "Check answers" }).click();
  await expect(page.getByTestId("score")).toBeVisible();
  await expect(page.locator('[data-testid^="tutor-"]').first()).toBeVisible();
  await page.getByRole("button", { name: "Continue to review" }).click();

  await expect(stage(page)).toHaveAttribute("data-stage", /review|summary/);
  if ((await stage(page).getAttribute("data-stage")) === "review") {
    await page.screenshot({ path: `${SHOTS}/33-today-review.png`, fullPage: true });
    await page.getByRole("button", { name: "Skip the rest of the review" }).click();
  }
  await expect(stage(page)).toHaveAttribute("data-stage", "summary");
  await expect(page.getByTestId("summary-verdict")).toBeVisible();
  await expect(page.getByTestId("summary-lines")).toContainText(/today/);
  await expect(page.getByTestId("summary-next")).toContainText("Next session:");
  await page.screenshot({ path: `${SHOTS}/34-today-summary.png`, fullPage: true });
});

test("the next session follows from the result, and the progress page shows it", async ({ page }) => {
  await page.goto("/today");
  const next = (await page.getByTestId("summary-next").textContent())!;
  await page.getByRole("button", { name: "Start another session" }).click();
  await expect(stage(page)).toHaveAttribute("data-stage", "diagnose");
  const label = (await page.getByTestId("coach-target").textContent())!.replace("Focus: ", "");
  // The summary named this focus (or kept the same one, one step easier).
  expect(next.includes(label) || /again/.test(next)).toBe(true);

  await page.goto("/progress");
  await expect(page.getByTestId("session-list")).toContainText("today");
});

test("navigation: four main items, everything else under More", async ({ page }) => {
  await page.goto("/");
  const main = page.getByLabel("Main");
  for (const name of ["Today", "Practice", "Progress", "Words"]) await expect(main.getByRole("link", { name, exact: false }).first()).toBeVisible();
  await main.getByText("More").click();
  for (const name of ["My path", "Study plan", "Skill map", "Lessons", "Passages", "My mistakes", "Speed", "Mock test", "Library"])
    await expect(page.getByRole("list", { name: "More pages" }).getByRole("link", { name })).toBeVisible();
  await page.goto("/practice");
  for (const name of ["Paraphrase hunter", "Mixed practice", "Placement test"]) await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
});
