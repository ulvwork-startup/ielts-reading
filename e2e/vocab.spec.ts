import { expect, test, type Page } from "@playwright/test";
import { itemPrompt } from "../src/lib/practice/display";
import { ALL_PASSAGES } from "./helpers";

test.describe.configure({ mode: "serial" });

const SHOTS = "test-results/screens";
const BEES = "bees-in-the-city";

/** Clicks a word in a paragraph of the open passage. */
async function tapWord(page: Page, paragraph: string, word: string) {
  await page.locator(`[data-paragraph-text="${paragraph}"] [data-w]`, { hasText: new RegExp(`^${word}$`) }).first().click();
}

test("tap a word: lemma, part of speech, definition, sentence; add it to the deck", async ({ page }) => {
  await page.goto(`/passages/${BEES}`);
  await expect(page.getByTestId("nav-due")).toHaveCount(0);

  await tapWord(page, "A", "gathers");
  const pop = page.getByTestId("word-popover");
  await expect(pop).toBeVisible();
  await expect(page.getByTestId("word-lemma")).toHaveText("gather");
  await expect(pop).toContainText("You tapped gathers");
  await expect(page.getByTestId("word-senses").locator("li").first()).not.toBeEmpty();
  await expect(page.getByTestId("word-sentence")).toContainText("Each female builds her own small nest, gathers pollen for her young");
  await expect(pop).toContainText("Open English WordNet");
  await page.screenshot({ path: `${SHOTS}/8-tap-a-word.png` });

  await pop.getByRole("button", { name: "Add to review deck" }).click();
  await expect(page.getByTestId("word-added")).toHaveText("✓ Added to your deck");
  await expect(page.getByTestId("nav-due")).toHaveText("1");

  // Tapping it again knows it is already saved; Escape closes the card.
  await page.keyboard.press("Escape");
  await expect(pop).toHaveCount(0);
  await tapWord(page, "A", "gathers");
  await expect(page.getByTestId("word-added")).toHaveText("✓ Already in your deck");
  await page.keyboard.press("Escape");

  // An -ing form: the verb comes first.
  await tapWord(page, "A", "producing");
  await expect(page.getByTestId("word-lemma")).toHaveText("produce");
  await expect(page.getByTestId("word-pos").first()).toHaveText("verb");
  await page.keyboard.press("Escape");

  // A second word for the deck.
  await tapWord(page, "A", "solitary");
  await expect(page.getByTestId("word-lemma")).toHaveText("solitary");
  await page.getByTestId("word-popover").getByRole("button", { name: "Add to review deck" }).click();
  await expect(page.getByTestId("nav-due")).toHaveText("2");

  // Selecting several words still highlights instead of looking up.
  await page.keyboard.press("Escape");
  const p = page.locator('[data-paragraph-text="B"]');
  const box = (await p.boundingBox())!;
  await page.mouse.move(box.x + 5, box.y + 8);
  await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 8, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByRole("toolbar", { name: "Highlight tools" })).toBeVisible();
  await expect(page.getByTestId("word-popover")).toHaveCount(0);
});

test("the placement test does not offer word lookup", async ({ page }) => {
  await page.goto("/placement");
  await page.getByRole("button", { name: /placement test/ }).click();
  await expect(page.getByTestId("placement-progress")).toBeVisible();
  await expect(page.locator("[data-w]")).toHaveCount(0);
});

test("review: recall first in the sentence, then the answer, then FSRS rating", async ({ page }) => {
  await page.goto("/words");
  await expect(page.getByTestId("due-count")).toHaveText("2");
  const card = page.getByTestId("review-card");
  await expect(card).toBeVisible();
  // Before revealing: the sentence and the word, no definition.
  await expect(page.getByTestId("review-sentence")).toContainText(/gathers pollen|Most wild bees are solitary/);
  await expect(page.getByTestId("review-answer")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/9-review-recall.png` });

  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByTestId("review-answer")).toBeVisible();
  const group = page.getByRole("group", { name: "Rate your recall" });
  await expect(group.getByRole("button")).toHaveCount(4);
  await expect(group.getByRole("button", { name: /Good/ })).toContainText(/\d+ (min|h|d)/);
  await page.screenshot({ path: `${SHOTS}/10-review-answer.png` });
  await group.getByRole("button", { name: /Good/ }).click();

  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("group", { name: "Rate your recall" }).getByRole("button", { name: /Again/ }).click();
  await expect(page.getByTestId("review-done")).toContainText("You remembered 1 of 2 words");

  // "Again" brings the card back within minutes; "Good" pushes it out by days.
  await page.reload();
  await expect(page.getByTestId("due-count")).toHaveText("0");
  await expect(page.getByTestId("deck").locator("li")).toHaveCount(2);
  await page.screenshot({ path: `${SHOTS}/11-words-deck.png`, fullPage: true });
});

/** The drill prompt as the server builds it, for every bank item, so the test can find the right sentence. */
const PROMPT_TO_QUOTE = new Map<string, string>();
for (const p of ALL_PASSAGES)
  for (const g of p.questionGroups)
    for (const item of g.items)
      if (item.evidence.length)
        PROMPT_TO_QUOTE.set(itemPrompt(g, item).replace(/_____/g, "…").replace(/\s+/g, " ").trim(), item.evidence[0].quote.slice(0, 30));

test("paraphrase hunter: no answer in the page, every match found, skill map updated", async ({ page, request }) => {
  const html = await (await request.get("/practice/paraphrase")).text();
  expect(html).not.toMatch(/\\?"(correct|correctIndex|shared|evidence|acceptedAnswers)\\?"\s*:/);

  await page.goto("/practice/paraphrase");
  let drills = 0;
  for (let i = 0; i < 10; i++) {
    const done = page.getByTestId("paraphrase-done");
    const drill = page.getByTestId("paraphrase-drill");
    await expect(done.or(drill).first()).toBeVisible();
    if (await done.isVisible()) break;
    const prompt = (await page.getByTestId("paraphrase-prompt").textContent())!.trim();
    const quote = PROMPT_TO_QUOTE.get(prompt);
    expect(quote, `prompt not in bank: ${prompt}`).toBeTruthy();
    const options = page.locator("[data-candidate]");
    const texts = await options.allTextContents();
    const right = texts.findIndex((t) => t.includes(quote!));
    expect(right).toBeGreaterThanOrEqual(0);
    if (i === 0) await page.screenshot({ path: `${SHOTS}/12-paraphrase-drill.png` });
    await options.nth(right).click();
    await expect(page.getByTestId("paraphrase-feedback")).toContainText("Found it.");
    if (i === 0) await page.screenshot({ path: `${SHOTS}/13-paraphrase-feedback.png` });
    drills++;
    await page.getByRole("button", { name: /Next|See results/ }).click();
  }
  await expect(page.getByTestId("paraphrase-hits")).toHaveText(`${drills}/${drills}`);
  expect(drills).toBeGreaterThanOrEqual(6);

  await page.goto("/skills");
  await expect(page.getByTestId("skill-sub-paraphrase")).toContainText(/\d+%/);
});
