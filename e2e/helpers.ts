import { expect, type Page } from "@playwright/test";
import { loadBank } from "../src/content/bank";
import { SEED_PASSAGES } from "../src/content/seed";
import type { Passage, QuestionGroup, QuestionItem } from "../src/lib/content/schema";

/** All passages the e2e database contains (hand-written + generated bank). */
export const ALL_PASSAGES: Passage[] = [...SEED_PASSAGES, ...loadBank().map((b) => b.passage)];

/** The question group on a passage that contains all the given numbers. */
export function findGroup(slug: string, numbers: number[]): QuestionGroup {
  const p = ALL_PASSAGES.find((x) => x.slug === slug);
  const g = p?.questionGroups.find((grp) => numbers.every((n) => grp.items.some((i) => i.number === n)));
  if (!g) throw new Error(`group not found: ${slug} ${numbers.join(",")}`);
  return g;
}

/** Enters the correct answer for one item through the real UI. */
export async function answerItem(page: Page, group: QuestionGroup, item: QuestionItem) {
  const n = item.number;
  const field = (role: "textbox" | "combobox") => page.getByRole(role, { name: `Question ${n}`, exact: true });

  switch (group.type) {
    case "true_false_not_given":
    case "yes_no_not_given": {
      const answer = (item as { answer: string }).answer;
      await page.locator(`li[data-question="${n}"]`).getByRole("radio", { name: answer.replace("_", " "), exact: true }).click();
      if (answer === "NOT_GIVEN") {
        const why = page.getByRole("textbox", { name: `Why is question ${n} NOT GIVEN?` });
        if (await why.isVisible()) await why.fill("The text covers the topic but never states this claim either way.");
      }
      return;
    }
    case "multiple_choice": {
      const mc = item as Extract<QuestionGroup, { type: "multiple_choice" }>["items"][number];
      for (const key of mc.answer) {
        const text = mc.options.find((o) => o.key === key)!.text;
        await page
          .locator(`li[data-question="${n}"]`)
          .getByRole(mc.answer.length > 1 ? "checkbox" : "radio", { name: text })
          .click();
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

/** Reads which passage and question numbers the page is showing (data attributes set by the app). */
export async function currentGroup(page: Page): Promise<QuestionGroup & { slug: string }> {
  const container = page.locator("[data-slug]").first();
  await expect(container).toBeVisible();
  const slug = (await container.getAttribute("data-slug"))!;
  const numbers = (await container.locator("[data-question]").evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-question")))));
  return { ...findGroup(slug, [...new Set(numbers)]), slug };
}

/** Saved session of the e2e learner (written by auth.setup.ts). */
export const LEARNER_STATE = "e2e/.auth/learner.json";
/** Test-only password for every e2e account (the e2e database is recreated each run). */
export const E2E_PASSWORD = "e2e-password-1";

/** Creates an account through the real sign-up form and waits until the app shows the signed-in user. */
export async function signUp(page: Page, u: { name: string; email: string; role: "student" | "teacher" }) {
  await page.goto("/signup");
  if (u.role === "teacher") await page.getByText("Teacher", { exact: true }).click();
  await page.getByLabel("Name").fill(u.name);
  await page.getByLabel("Email").fill(u.email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByTestId("user-menu")).toContainText(u.name);
}

export const maxScore = (p: Passage) =>
  p.questionGroups.reduce((n, g) => n + g.items.reduce((m, i) => m + ("options" in i ? i.answer.length : 1), 0), 0);
