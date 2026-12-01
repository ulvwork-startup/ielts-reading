import { expect, test, type Page } from "@playwright/test";
import { SEED_PASSAGES } from "../src/content/seed";
import type { Passage, QuestionGroup } from "../src/lib/content/schema";
import { offsetGroup } from "../src/lib/mock/mock";
import { itemPrompt } from "../src/lib/practice/display";
import { ALL_PASSAGES, answerItem } from "./helpers";

test.describe.configure({ mode: "serial" });

const SHOTS = "test-results/screens";
const passageOf = (slug: string) => ALL_PASSAGES.find((p) => p.slug === slug)!;

/** Answers every visible question (li[data-question]) of a passage correctly, with an optional 1–40 offset. */
async function answerVisible(page: Page, passage: Passage, offset = 0, scope = page.locator("body")) {
  const shown = new Set(await scope.locator("[data-question]").evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-question")))));
  for (const g of passage.questionGroups) {
    const og = offsetGroup(g, offset) as QuestionGroup;
    for (const item of og.items) if (shown.has(item.number)) await answerItem(page, og, item);
  }
}

test("time coach after a passage: 20-minute target and time per question type", async ({ page }) => {
  const passage = SEED_PASSAGES[0];
  await page.clock.install();
  await page.goto(`/passages/${passage.slug}`);
  await expect(page.getByLabel("Time elapsed")).toContainText("/ 20:00");
  // Answer every question, but spend 3 minutes on each matching-headings question.
  for (const g of passage.questionGroups)
    for (const item of g.items) {
      if (g.type === "matching_headings") await page.clock.fastForward("03:00");
      await answerItem(page, g, item);
    }
  await page.getByRole("button", { name: "Check answers" }).click();
  const coach = page.getByTestId("time-coach");
  await expect(coach).toBeVisible();
  await expect(page.getByTestId("time-vs-target")).toContainText("of 20:00");
  // The coach names the type that cost the most time and marks it over budget.
  await expect(page.getByTestId("time-slowest")).toContainText("Most time lost on: Matching headings");
  await expect(page.getByTestId("time-type-matching_headings")).toContainText("▲");
  await expect(page.getByTestId("time-type-matching_headings")).toContainText("180 s");
  await expect(page.getByTestId("time-type-true_false_not_given")).not.toContainText("▲");
  await coach.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/14-time-coach.png` });
});

test("timed reading and repeated reading count only with comprehension", async ({ page, request }) => {
  // No answers in the speed page before the learner checks.
  const html = await (await request.get("/practice/speed")).text();
  expect(html).not.toMatch(/acceptedAnswers|\\?"evidence\\?"\s*:|\\?"answer\\?"\s*:|\\?"correct\\?"\s*:/);
  for (const tab of ["skim", "scan"]) {
    const t = await (await request.get(`/practice/speed?tab=${tab}`)).text();
    expect(t).not.toMatch(/\\?"(correct|correctIndex|correctParagraph|answer|evidence)\\?"\s*:/);
  }
  // Reading takes real minutes: the browser clock is moved forward instead of waiting.
  await page.clock.install();
  await page.goto("/practice/speed");
  const trainer = page.getByTestId("reading-trainer");
  const slug = (await trainer.getAttribute("data-slug"))!;
  const passage = passageOf(slug);

  // Timed reading.
  await page.getByRole("button", { name: "Start reading" }).click();
  await expect(page.getByTestId("reading-text")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/15-speed-reading.png` });
  await page.clock.fastForward("01:30");
  await page.getByRole("button", { name: "Done reading" }).click();
  await expect(page.getByTestId("reading-text")).toHaveCount(0); // text hidden for the questions
  await answerVisible(page, passage, 0, page.getByTestId("reading-questions"));
  await page.getByRole("button", { name: "Check comprehension" }).click();
  await expect(page.getByTestId("reading-counted")).toContainText("Counted");
  const wpm = Number((await page.getByTestId("wpm-1").textContent())!.replace(/\D/g, ""));
  // ~350–850 words in 90 s: a plausible exam reading speed, counted.
  expect(wpm).toBeGreaterThan(150);
  expect(wpm).toBeLessThanOrEqual(800);
  await page.screenshot({ path: `${SHOTS}/16-speed-result.png` });

  // Repeated reading on a new passage: two reads, then the questions.
  await page.getByRole("button", { name: "New passage" }).click();
  await expect(page.getByTestId("reading-ready")).toBeVisible();
  const slug2 = (await page.getByTestId("reading-trainer").getAttribute("data-slug"))!;
  await page.getByRole("radio", { name: "Repeated reading" }).click();
  await page.getByRole("button", { name: "Start reading" }).click();
  await page.clock.fastForward("01:40");
  await page.getByRole("button", { name: "Done reading" }).click();
  await expect(page.getByTestId("reading-between")).toContainText("WPM");
  await page.getByRole("button", { name: /Read again/ }).click();
  await page.clock.fastForward("01:20");
  await page.getByRole("button", { name: "Done reading" }).click();
  await page.getByRole("button", { name: "Go to the questions" }).click();
  await answerVisible(page, passageOf(slug2), 0, page.getByTestId("reading-questions"));
  await page.getByRole("button", { name: "Check comprehension" }).click();
  // Second read of the same text is faster (repeated reading builds fluency).
  const w1 = Number((await page.getByTestId("wpm-1").textContent())!.replace(/\D/g, ""));
  const w2 = Number((await page.getByTestId("wpm-2").textContent())!.replace(/\D/g, ""));
  expect(w2).toBeGreaterThan(w1);
  await expect(page.getByTestId("reading-counted")).toContainText("Counted");

  await page.reload();
  await expect(page.getByTestId("speed-history").locator("li")).toHaveCount(3);
  await expect(page.getByTestId("current-wpm")).not.toContainText("—");
});

test("skimming: main idea in limited time", async ({ page }) => {
  await page.goto("/practice/speed?tab=skim");
  for (let i = 0; i < 5; i++) {
    const drill = page.getByTestId("skim-drill");
    if (!(await drill.isVisible())) break;
    await page.getByRole("button", { name: "Show the paragraph" }).click();
    await expect(page.getByTestId("skim-countdown")).toBeVisible();
    const text = (await page.getByTestId("skim-text").textContent())!.trim();
    if (i === 0) await page.screenshot({ path: `${SHOTS}/17-skim.png` });
    await page.getByRole("button", { name: "I have the gist" }).click();
    // The right heading: the matching-headings item for this paragraph.
    let heading = "";
    for (const p of ALL_PASSAGES)
      for (const g of p.questionGroups)
        if (g.type === "matching_headings")
          for (const it of g.items) if (p.paragraphs.find((x) => x.label === it.paragraph)?.text === text) heading = g.headings.find((h) => h.key === it.answer)!.text;
    expect(heading).not.toBe("");
    await page.locator("[data-option]", { hasText: heading }).first().click();
    await expect(page.getByTestId("skim-feedback")).toContainText("Right");
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await expect(page.getByTestId("skim-done")).toContainText("5/5");
});

test("scanning: find the paragraph fast", async ({ page }) => {
  const where = new Map<string, string>();
  for (const p of ALL_PASSAGES)
    for (const g of p.questionGroups)
      for (const it of g.items)
        if (it.evidence.length) where.set(itemPrompt(g, it).replace(/_____/g, "…").replace(/\s+/g, " ").trim(), it.evidence[0].paragraph);
  await page.goto("/practice/speed?tab=scan");
  for (let i = 0; i < 5; i++) {
    await page.getByRole("button", { name: "Start scanning" }).click();
    const prompt = (await page.getByTestId("scan-prompt").textContent())!.trim();
    const label = where.get(prompt)!;
    expect(label, prompt).toBeTruthy();
    await page.locator(`[data-paragraph="${label}"]`).click();
    await expect(page.getByTestId("scan-feedback")).toContainText("Found in");
    if (i === 0) await page.screenshot({ path: `${SHOTS}/18-scan.png` });
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await expect(page.getByTestId("scan-done")).toContainText("5/5");
  await page.goto("/skills");
  await expect(page.getByTestId("skill-sub-skimming")).toContainText("100%");
  // Scanning also has answers from lessons and placement (items tagged "scanning"), so only check it is filled.
  await expect(page.getByTestId("skill-sub-scanning")).toContainText(/\d+%/);
});

/** Answers all questions on the open mock tab. */
async function answerTab(page: Page) {
  const box = page.locator("[data-offset]");
  const slug = (await box.getAttribute("data-slug"))!;
  const offset = Number(await box.getAttribute("data-offset"));
  await answerVisible(page, passageOf(slug), offset, box);
}

test("full mock test: 40 questions in 3 passages, all correct → 40/40, estimated band 9", async ({ page, request }) => {
  await page.goto("/mock");
  await page.screenshot({ path: `${SHOTS}/19-mock-intro.png` });
  await page.getByRole("button", { name: "Start the 60-minute test" }).click();
  await expect(page.getByTestId("mock-exam")).toBeVisible();
  await expect(page.getByTestId("mock-timer")).toHaveText(/^(60:00|59:5\d)$/);
  await expect(page.getByTestId("mock-navigator").getByRole("button")).toHaveCount(40);

  // No answers in the page before submitting.
  const html = await (await request.get(page.url())).text();
  expect(html).not.toMatch(/acceptedAnswers|\\?"evidence\\?"\s*:|\\?"answer\\?"\s*:/);

  for (let t = 0; t < 3; t++) {
    await page.getByRole("tab", { name: `Passage ${t + 1}` }).click();
    await answerTab(page);
    if (t === 0) await page.screenshot({ path: `${SHOTS}/20-mock-exam.png` });
  }
  await expect(page.getByTestId("mock-answered")).toHaveText(/^(\d+)\/\1 answered$/);
  // The navigator jumps to a question on another passage.
  await page.getByRole("button", { name: /^Question 2,/ }).click();
  await expect(page.getByRole("tab", { name: "Passage 1" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("button", { name: "Submit test" }).click();
  await expect(page.getByTestId("mock-result")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("mock-score")).toHaveText("40/40");
  await expect(page.getByTestId("mock-band")).toHaveText("9.0");
  await expect(page.getByTestId("mock-result")).toContainText("Estimated band");
  await expect(page.getByTestId("mock-by-passage").locator("tr")).toHaveCount(3);
  await expect(page.getByTestId("time-coach")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/21-mock-result.png`, fullPage: true });
  // Evidence feedback in the review.
  await page.getByRole("button", { name: /Show evidence for/ }).first().click();
  await expect(page.locator("mark[data-evidence='true']").first()).toBeVisible();
});

test("mock test survives a reload with the same clock, then submits itself at 00:00", async ({ page }) => {
  await page.clock.install();
  await page.goto("/mock");
  await page.getByRole("button", { name: "Start the 60-minute test" }).click();
  await expect(page.getByTestId("mock-exam")).toBeVisible();
  const first = page.locator("[data-offset]");
  const slug = (await first.getAttribute("data-slug"))!;
  const g = passageOf(slug).questionGroups[0];
  await answerItem(page, g, g.items[0]);
  await expect(page.getByTestId("mock-save-state")).toHaveText("All answers saved", { timeout: 10_000 });

  await page.clock.fastForward("10:00");
  await expect(page.getByTestId("mock-timer")).toHaveText(/^(50|49):\d\d$/);
  await page.reload();
  // Same answers; the server clock decides the time left (no time is given back by reloading).
  await expect(page.getByTestId("mock-answered")).toHaveText(/^1\/\d+ answered$/);
  await expect(page.getByTestId("mock-timer")).toHaveText(/^(60:00|59:\d\d)$/);
  await page.goto("/mock");
  await expect(page.getByTestId("mock-resume")).toBeVisible();
  await page.getByRole("link", { name: "Continue the test" }).click();
  await expect(page.getByTestId("mock-exam")).toBeVisible();

  // Time runs out: the answers are submitted automatically.
  await page.clock.fastForward("01:01:00");
  await expect(page.getByTestId("mock-result")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("mock-result")).toContainText("submitted automatically");
  await expect(page.getByTestId("mock-score")).toHaveText(/^[1-9]\/40$/);
  await page.goto("/mock");
  await expect(page.getByTestId("mock-history").locator("li")).toHaveCount(2);
});
