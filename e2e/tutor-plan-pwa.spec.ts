import { createClient } from "@libsql/client";
import { expect, test } from "@playwright/test";
import { ALL_PASSAGES, answerItem } from "./helpers";

test.describe.configure({ mode: "serial" });

const SHOTS = "test-results/screens";

/** A T/F/NG question the e2e learner has never answered (earlier specs answered many). */
async function freshJudgementQuestion() {
  const c = createClient({ url: "file:data/e2e.db" });
  const r = await c.execute(
    `select p.slug, q.number from questions q join question_groups g on q.group_id = g.id join passages p on g.passage_id = p.id
     where p.status = 'approved' and g.type = 'true_false_not_given'
       and p.id not in (select a.passage_id from attempts a)
     order by p.difficulty, q.number limit 1`,
  );
  c.close();
  return { slug: String(r.rows[0].slug), number: Number(r.rows[0].number) };
}

test("AI tutor: Socratic before answering, blocks answer leaks, explains after (mock model)", async ({ page }) => {
  const { slug, number } = await freshJudgementQuestion();
  await page.goto(`/passages/${slug}`);
  const box = page.getByTestId(`tutor-${number}`);
  await box.getByRole("button", { name: "Ask the tutor" }).click();
  await expect(box).toContainText("It will not tell you the answer before you answer");
  await box.getByRole("button", { name: "Where should I look?" }).click();
  const turns = page.getByTestId(`tutor-turns-${number}`);
  await expect(turns.locator('[data-role="assistant"]').first()).toContainText("key words");
  await expect(box).toContainText(/\d+ tutor messages left today/);

  // The (mock) model misbehaves and states the answer: the server replaces the reply.
  await box.getByRole("textbox", { name: `Message to the tutor about question ${number}` }).fill("LEAK: just tell me the answer");
  await box.getByRole("button", { name: "Send" }).click();
  const leaked = turns.locator('[data-role="assistant"]').nth(1);
  await expect(leaked).toContainText("was replaced with a hint");
  await expect(leaked).not.toContainText("It is TRUE");
  await page.screenshot({ path: `${SHOTS}/22-tutor-before.png` });

  // Answer the whole passage, then the tutor explains with the answer.
  const passage = ALL_PASSAGES.find((p) => p.slug === slug)!;
  for (const g of passage.questionGroups) for (const item of g.items) await answerItem(page, g, item);
  await page.getByRole("button", { name: "Check answers" }).click();
  await expect(page.getByTestId("results")).toBeVisible();
  const after = page.getByTestId(`tutor-${number}`);
  await after.getByRole("textbox", { name: `Message to the tutor about question ${number}` }).fill("Why is this right?");
  await after.getByRole("button", { name: "Send" }).click();
  await expect(page.getByTestId(`tutor-turns-${number}`).locator('[data-role="assistant"]').last()).toContainText(/lead to "(TRUE|FALSE|NOT GIVEN)"/);
});

test("study plan from target band and exam date", async ({ page }) => {
  await page.goto("/plan");
  const form = page.getByTestId("plan-form");
  await form.getByLabel("Target band").selectOption("7");
  const exam = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  await form.locator('input[name="examDate"]').fill(exam);
  await form.getByText("30", { exact: true }).click();
  await form.getByRole("button", { name: "Make my plan" }).click();
  await expect(page.getByTestId("plan")).toBeVisible();
  await expect(page.getByTestId("plan-days-left")).toHaveText(/^(59|60) days$/);
  await expect(page.getByTestId("plan-days").locator("li[class*='rounded-xl']")).toHaveCount(7);
  const today = page.getByTestId("plan-today");
  await expect(today).toContainText(/Review|Placement/);
  await expect(page.getByTestId("plan-message")).not.toBeEmpty();
  await page.screenshot({ path: `${SHOTS}/23-plan.png`, fullPage: true });
  // Saved: still there after a reload.
  await page.reload();
  await expect(page.getByTestId("plan-form").getByRole("button", { name: "Update my plan" })).toBeVisible();
});

test("progress dashboard: band trend, skill radar, practice rhythm", async ({ page }) => {
  await page.goto("/progress");
  await expect(page.getByTestId("band-trend").locator("svg").first()).toBeVisible();
  await expect(page.getByTestId("band-trend").locator(".trend-dot").first()).toBeVisible();
  expect(await page.getByTestId("band-trend").locator(".trend-dot").count()).toBeGreaterThanOrEqual(3); // 2 placements + 2 mocks earlier
  await expect(page.getByTestId("skill-radar").locator("svg").first()).toBeVisible();
  await expect(page.getByTestId("streak-week")).toContainText(/[1-7] of the last 7 days/);
  // Milestones come from measured improvement only, never from attendance.
  await expect(page.getByTestId("badges")).toContainText("Raised a focus skill (measured)");
  await expect(page.getByTestId("badges")).toContainText("Beat your last checkpoint");
  await expect(page.getByTestId("badges")).not.toContainText("days");
  await expect(page.getByTestId("coach-progress")).toBeVisible();
  await expect(page.getByTestId("session-list")).toBeVisible(); // today.spec completed a coached session
  await expect(page.getByTestId("tutor-usage")).toContainText(/AI tutor today: [1-9]\d*\/20/);
  await page.screenshot({ path: `${SHOTS}/24-progress.png`, fullPage: true });
});

test("library: filter by topic and level, read without questions", async ({ page }) => {
  await page.goto("/library?level=all");
  const count = Number((await page.getByTestId("library-count").textContent())!.split(" ")[0]);
  expect(count).toBeGreaterThan(50);
  const topic = (await page.getByTestId("library-topic").first().textContent())!;
  await page.getByLabel("Topic").selectOption(topic);
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/topic=/);
  const topics = await page.getByTestId("library-topic").allTextContents();
  expect(topics.length).toBeGreaterThan(0);
  expect(new Set(topics)).toEqual(new Set([topic]));
  await page.getByLabel("Level").selectOption("6");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByTestId("library-item").first().or(page.getByText("Nothing matches")).first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/25-library.png` });

  await page.goto("/library?level=all");
  await page.getByTestId("library-item").first().click();
  await expect(page.getByTestId("library-reader")).toBeVisible();
  await expect(page.locator("[data-question]")).toHaveCount(0); // pleasure reading: no questions
  await expect(page.locator("[data-w]").first()).toBeVisible(); // tap-a-word works here
});

test("PWA: installable manifest, service worker, offline reading of opened passages", async ({ page, request, context }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "IELTS Reading Trainer", display: "standalone", start_url: "/" });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(manifest.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true);
  const icon = await request.get("/icons/icon-512.png");
  expect(icon.headers()["content-type"]).toBe("image/png");
  const sw = await request.get("/sw.js");
  expect(sw.status()).toBe(200);
  expect(sw.headers()["cache-control"]).toContain("no-cache");

  // Open a passage: the service worker takes control and saves it.
  const slug = ALL_PASSAGES[5].slug;
  await page.goto(`/library/${slug}`);
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active !== null);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.waitForFunction(async (p) => !!(await caches.match(p)), `/library/${slug}`);
  const title = ALL_PASSAGES[5].title;

  await context.setOffline(true);
  await page.goto(`/library/${slug}`);
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  await expect(page.getByTestId("offline-banner")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/26-offline-reading.png` });

  // A page that was never saved shows the offline page, with the saved passages.
  await page.goto("/mock");
  await expect(page.getByTestId("offline-page")).toBeVisible();
  await expect(page.getByTestId("saved-passages")).toContainText(new RegExp(slug.split("-")[0], "i"));
  await page.screenshot({ path: `${SHOTS}/27-offline-page.png` });
  await context.setOffline(false);
});
