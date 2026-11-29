import { expect, test, type Page } from "@playwright/test";
import { SEED_PASSAGES } from "../src/content/seed";
import type { Passage, QuestionGroup, QuestionItem } from "../src/lib/content/schema";

/** Enters the correct answer for one item through the real UI. */
async function answerItem(page: Page, group: QuestionGroup, item: QuestionItem) {
  const n = item.number;
  const field = (role: "textbox" | "combobox") => page.getByRole(role, { name: `Question ${n}`, exact: true });

  switch (group.type) {
    case "true_false_not_given":
    case "yes_no_not_given": {
      const answer = (item as { answer: string }).answer.replace("_", " ");
      await page.locator(`li[data-question="${n}"]`).getByRole("radio", { name: answer, exact: true }).click();
      return;
    }
    case "multiple_choice": {
      const mc = item as Extract<QuestionGroup, { type: "multiple_choice" }>["items"][number];
      for (const key of mc.answer) {
        const text = mc.options.find((o) => o.key === key)!.text;
        await page.locator(`li[data-question="${n}"]`).getByRole(mc.answer.length > 1 ? "checkbox" : "radio", { name: text }).click();
      }
      return;
    }
    case "matching_information":
    case "matching_headings":
    case "matching_features":
    case "matching_sentence_endings":
      await field("combobox").selectOption((item as { answer: string }).answer);
      return;
    case "summary_completion":
      if (group.wordBank) {
        await field("combobox").selectOption((item as { acceptedAnswers: string[] }).acceptedAnswers[0]);
        return;
      }
      await field("textbox").fill((item as { acceptedAnswers: string[] }).acceptedAnswers[0]);
      return;
    default:
      await field("textbox").fill((item as { acceptedAnswers: string[] }).acceptedAnswers[0]);
  }
}

const maxScore = (p: Passage) =>
  p.questionGroups.reduce(
    (n, g) => n + g.items.reduce((m, i) => m + ("options" in i ? i.answer.length : 1), 0),
    0,
  );

for (const passage of SEED_PASSAGES) {
  test(`solves "${passage.title}" end to end with full marks`, async ({ page, request }) => {
    // 1. Answers and evidence must not be in the page before submitting.
    const html = await (await request.get(`/passages/${passage.slug}`)).text();
    expect(html).toContain(passage.paragraphs[0].text.slice(0, 40));
    expect(html).not.toMatch(/acceptedAnswers/);
    expect(html).not.toMatch(/\\?"answer\\?"\s*:/);
    expect(html).not.toMatch(/\\?"evidence\\?"\s*:/);

    await page.goto(`/passages/${passage.slug}`);
    await expect(page.getByRole("heading", { name: passage.title, level: 1 })).toBeVisible();

    // 2. Answer every question through the UI.
    for (const group of passage.questionGroups) for (const item of group.items) await answerItem(page, group, item);
    const itemCount = passage.questionGroups.reduce((n, g) => n + g.items.length, 0);
    await expect(page.getByText(`${itemCount}/${itemCount} answered`)).toBeVisible();

    // 3. Submit and check the score and per-question feedback.
    await page.getByRole("button", { name: "Check answers" }).click();
    const max = maxScore(passage);
    await expect(page.getByTestId("score")).toHaveText(`${max}/${max}`);
    for (const group of passage.questionGroups)
      for (const item of group.items) await expect(page.getByTestId(`feedback-${item.number}`)).toContainText("Correct");
  });
}

test("wrong answer: evidence, reflection and the mistakes log", async ({ page }) => {
  const passage = SEED_PASSAGES[0]; // Bees in the City
  await page.goto(`/passages/${passage.slug}`);

  // Q3 is NOT GIVEN; answer FALSE and say we were sure.
  await page.locator('li[data-question="3"]').getByRole("radio", { name: "FALSE", exact: true }).click();
  await page.getByRole("radiogroup", { name: "How sure are you about question 3?" }).getByRole("radio", { name: "Sure", exact: true }).click();
  await page.getByRole("button", { name: "Check answers" }).click();
  // Unanswered questions need a second click to confirm.
  await page.getByRole("button", { name: /Submit with \d+ unanswered/ }).click();

  await expect(page.getByTestId("score")).toHaveText("0/16");
  const fb = page.getByTestId("feedback-3");
  await expect(fb).toContainText("Correct: NOT GIVEN");
  await expect(fb).toContainText("FALSE means the text says the opposite");
  await expect(page.getByText(/You were sure about 1 wrong answer/)).toBeVisible();

  // Evidence highlighting for a question that has evidence.
  await page.getByRole("button", { name: "Show evidence for 1", exact: true }).click();
  await expect(page.locator("mark[data-evidence='true']").first()).toHaveText("Most wild bees are solitary.");
  await expect(page.getByTestId("feedback-1")).toContainText("The text says");

  // Reflection is saved and shows up in the mistakes log.
  await fb.getByRole("radio", { name: "I wasn't sure how this question type works" }).click();
  await fb.getByRole("textbox").fill("The text never compares Europe and North America.");
  await fb.getByRole("button", { name: "Save to my mistakes" }).click();
  await expect(fb.getByText("Saved")).toBeVisible();

  await page.goto("/mistakes");
  const entry = page.getByTestId("mistakes").locator("li", { hasText: "Urban beekeeping is more popular" }).first();
  await expect(entry).toContainText("You answered: FALSE");
  await expect(entry).toContainText("The text never compares Europe and North America.");
  await expect(entry).toContainText("I wasn't sure how this question type works");
});

test("highlight and note tools", async ({ page }) => {
  const passage = SEED_PASSAGES[1];
  await page.goto(`/passages/${passage.slug}`);
  // Select two words inside paragraph A.
  await page.evaluate(() => {
    const p = document.querySelector('[data-paragraph-text="A"]')!;
    const node = [...p.childNodes].map((c) => c.firstChild ?? c).find((n) => n.textContent?.includes("Low-cost airlines"))!;
    const textNode = node.nodeType === Node.TEXT_NODE ? node : node.firstChild!;
    const i = textNode.textContent!.indexOf("Low-cost airlines");
    const range = document.createRange();
    range.setStart(textNode, i);
    range.setEnd(textNode, i + "Low-cost airlines".length);
    const sel = getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    p.closest("article")!.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
  await page.getByRole("button", { name: "Add note" }).click();
  await page.getByRole("textbox", { name: "Note" }).fill("cheap flights");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("mark[data-hl-id]")).toContainText("Low-cost airlines");

  // Persists across reloads.
  await page.reload();
  await expect(page.locator("mark[data-hl-id]")).toContainText("Low-cost airlines");
  await page.getByRole("button", { name: /Highlights & notes \(1\)/ }).click();
  await expect(page.getByText("cheap flights")).toBeVisible();
});
