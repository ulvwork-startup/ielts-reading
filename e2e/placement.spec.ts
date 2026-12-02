import { expect, test, type Page } from "@playwright/test";
import { ALL_PASSAGES, answerItem, currentGroup } from "./helpers";

test.describe.configure({ mode: "serial" });

const SHOTS = "test-results/screens";

/** Answers the open placement set: all correct, or all blank. */
async function answerSet(page: Page, mode: "correct" | "blank", step: number): Promise<void> {
  await expect(page.getByTestId("placement-progress")).toContainText(`Set ${step}`);
  // Answers must not be in the page while the test runs.
  const html = await page.content();
  expect(html).not.toMatch(/acceptedAnswers|\\?"evidence\\?"\s*:/);
  const g = await currentGroup(page);
  if (mode === "correct") for (const item of g.items) await answerItem(page, g, item);
  await page.getByRole("button", { name: "Save and continue" }).click();
  if (mode === "blank") await page.getByRole("button", { name: /Continue with \d+ blank/ }).click();
}

async function runPlacement(page: Page, mode: "correct" | "blank") {
  for (let step = 1; step <= 6; step++) {
    const progress = page.getByTestId("placement-progress");
    const result = page.getByTestId("placement-result");
    await expect(progress.or(result).first()).toBeVisible();
    if (await result.isVisible()) return;
    await answerSet(page, mode, step);
    // Wait until the next set (different passage) or the result appears.
    await expect(page.getByTestId("placement-result").or(page.getByText(`Set ${step + 1}`, { exact: false })).first()).toBeVisible();
  }
}

test("before placement the path asks for the test", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("home-start")).toContainText("First, a 15-minute placement test");
  // A new learner pressing the one home button goes to the placement test first.
  await page.getByRole("button", { name: "Start today's session" }).click();
  await expect(page).toHaveURL(/\/placement$/);
  await page.goto("/path");
  await expect(page.getByTestId("path-unplaced")).toBeVisible();
});

test("adaptive placement test end to end: all correct → high band, saved, path and skill map", async ({ page }) => {
  await page.goto("/placement");
  await expect(page.getByTestId("placement-intro")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/1-placement-intro.png`, fullPage: true });
  await page.getByRole("button", { name: "Start the placement test" }).click();

  const bands: number[] = [];
  for (let step = 1; step <= 6; step++) {
    await expect(page.getByTestId("placement-progress").or(page.getByTestId("placement-result")).first()).toBeVisible();
    if (await page.getByTestId("placement-result").isVisible()) break;
    const g = await currentGroup(page);
    bands.push(findBand(g.slug));
    if (step === 1) await page.screenshot({ path: `${SHOTS}/2-placement-set.png`, fullPage: true });
    await answerSet(page, "correct", step);
    await expect(page.getByTestId("placement-result").or(page.getByText(`Set ${step + 1}`)).first()).toBeVisible();
  }

  const result = page.getByTestId("placement-result");
  await expect(result).toBeVisible();
  expect(bands.length).toBeGreaterThanOrEqual(4);
  // Adaptive: with every answer right, the sets get harder.
  expect(bands.at(-1)!).toBeGreaterThan(bands[0]);
  const band = Number(await page.getByTestId("placement-band").textContent());
  expect(band).toBeGreaterThanOrEqual(8);
  await expect(page.getByTestId("placement-cefr")).toContainText(/C1|C2/);
  // Even a perfect placement starts on a level: Band 9 is earned on the path.
  await expect(page.getByTestId("placement-level")).toHaveText(band >= 8.5 ? "Band 8.5" : `Band ${band.toFixed(1)}`);
  await page.screenshot({ path: `${SHOTS}/3-placement-result.png`, fullPage: true });

  // Saved: a fresh visit shows the last result.
  await page.goto("/placement");
  await expect(page.getByTestId("placement-result")).toContainText("Your last placement result");
  await expect(page.getByTestId("placement-band")).toHaveText(band.toFixed(1));

  await page.goto("/path");
  await expect(page.getByTestId("level-ladder")).toBeVisible();
  await expect(page.getByTestId("level-ladder").locator('[data-state="current"]')).toHaveCount(1);

  await page.goto("/skills");
  await expect(page.getByTestId("skill-types")).toBeVisible();
  await expect(page.getByTestId("weakest-area")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/4-skill-map.png`, fullPage: true });
});

test("retake with blank answers → bottom level, then mastery unlocks the next level", async ({ page }) => {
  await page.goto("/placement");
  await page.getByRole("button", { name: "Retake the placement test" }).click();
  await expect(page.getByTestId("placement-progress")).toBeVisible();
  await runPlacement(page, "blank");
  await expect(page.getByTestId("placement-result")).toBeVisible();
  expect(Number(await page.getByTestId("placement-band").textContent())).toBeLessThanOrEqual(4.5);
  await expect(page.getByTestId("placement-level")).toHaveText("Band 4.0");

  await page.getByRole("link", { name: "Go to my path" }).click();
  await expect(page.getByTestId("current-level")).toHaveText("Level: Band 4.0");
  await expect(page.getByTestId("recommended-passage")).toHaveCount(3);
  await page.screenshot({ path: `${SHOTS}/5-path-band4.png`, fullPage: true });

  // Solve recommended band-4 passages with full marks until the level unlocks (80% over recent answers).
  let unlocked = false;
  for (let i = 0; i < 4 && !unlocked; i++) {
    await page.goto("/path");
    const link = page.getByTestId("recommended-passage").first();
    const slug = (await link.getAttribute("data-slug-link"))!;
    expect(findBand(slug)).toBe(4);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/passages/${slug}$`));
    const passage = passageOf(slug);
    for (const group of passage.questionGroups) for (const item of group.items) await answerItem(page, group, item);
    await page.getByRole("button", { name: "Check answers" }).click();
    await expect(page.getByTestId("results")).toBeVisible();
    unlocked = await page.getByTestId("level-up").isVisible();
  }
  expect(unlocked).toBe(true);
  await expect(page.getByTestId("level-up")).toContainText("unlocked Band 4.5");
  await page.screenshot({ path: `${SHOTS}/6-level-up.png`, fullPage: true });

  await page.goto("/path");
  await expect(page.getByTestId("current-level")).toHaveText("Level: Band 4.5");
  await expect(page.getByTestId("level-ladder").locator('[data-state="done"]')).toContainText("4.0");
  await page.screenshot({ path: `${SHOTS}/7-path-band4.5.png`, fullPage: true });
});

// ---------- helpers ----------

const passageOf = (slug: string) => ALL_PASSAGES.find((p) => p.slug === slug)!;
const findBand = (slug: string) => passageOf(slug).difficulty;
