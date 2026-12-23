import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { SEED_PASSAGES } from "../src/content/seed";
import { signUp } from "./helpers";

/**
 * Phase 10 (features 26–29): a teacher creates a class, students join with the code, the teacher starts a
 * reading and watches it live (question, progress, leaving the app, focus loss), then sees the analysis.
 * Also checks who may see what, and that answers never reach the browser before submitting.
 */

test.use({ storageState: { cookies: [], origins: [] } });

const passage = SEED_PASSAGES[0]; // Bees in the City; Q3 is NOT GIVEN
const LIVE = { timeout: 15_000 }; // heartbeat every 2.5 s + live poll every 2.5 s

async function person(browser: Browser, baseURL: string, u: { name: string; email: string; role: "student" | "teacher" }) {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await signUp(page, u);
  return { context, page };
}

/** Makes the browser report that the page was hidden / shown again (what a tab or app switch does). */
/**
 * A page that must not exist for this user: the not-found screen, and none of the class's data.
 * (The HTTP status is 200 when notFound() runs inside a streamed Suspense boundary, so check the content.)
 */
async function expectHidden(page: Page, url: string, secrets: string[]) {
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "This page is not given." })).toBeVisible();
  const body = await page.locator("body").innerText();
  for (const s of secrets) expect(body).not.toContain(s);
}

const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

/** Makes the page lose / regain focus while staying visible (what an assistant overlay does). */
const setUnfocused = (page: Page, unfocused: boolean) =>
  page.evaluate((u) => {
    document.hasFocus = () => !u;
    window.dispatchEvent(new Event(u ? "blur" : "focus"));
  }, unfocused);

test("teacher runs a live class reading and sees each student's results", async ({ browser }, testInfo) => {
  test.setTimeout(180_000);
  const baseURL = testInfo.project.use.baseURL!;
  const contexts: BrowserContext[] = [];
  const make = async (u: Parameters<typeof person>[2]) => {
    const p = await person(browser, baseURL, u);
    contexts.push(p.context);
    return p;
  };

  // 1. Teacher creates a class.
  const teacher = await make({ name: "Ms Kaya", email: "kaya@e2e.test", role: "teacher" });
  await expect(teacher.page).toHaveURL(/\/teach$/);
  await teacher.page.getByLabel("New class name").fill("Monday B2");
  await teacher.page.getByRole("button", { name: "Create class" }).click();
  await expect(teacher.page.getByRole("heading", { name: "Monday B2" })).toBeVisible();
  const code = (await teacher.page.getByTestId("class-code").textContent())!.trim();
  const classUrl = teacher.page.url();
  await teacher.page.getByRole("link", { name: "Start a reading" }).click();
  await expect(teacher.page.getByTestId("no-students-warning")).toContainText(code);

  // 2. Two students join with the code (typed in lower case with a space).
  const ali = await make({ name: "Ali", email: "ali@e2e.test", role: "student" });
  const bea = await make({ name: "Bea", email: "bea@e2e.test", role: "student" });
  for (const s of [ali, bea]) {
    await s.page.goto("/classes");
    await s.page.getByLabel("Class code").fill(`${code.slice(0, 3).toLowerCase()} ${code.slice(3)}`);
    await s.page.getByRole("button", { name: "Join" }).click();
    await expect(s.page.getByRole("status")).toContainText("You joined Monday B2");
  }

  // 3. Teacher starts the reading; the live view opens.
  await teacher.page.goto(classUrl);
  await teacher.page.getByRole("link", { name: "Start a reading" }).click();
  await expect(teacher.page.getByRole("heading", { name: "Start a reading" })).toBeVisible();
  await expect(teacher.page.getByRole("button", { name: "Start reading for the class" })).toBeDisabled();
  await teacher.page.getByRole("combobox", { name: "Band" }).selectOption(String(passage.difficulty));
  await teacher.page.getByRole("radiogroup", { name: "Passage" }).getByText(passage.title).click();
  await expect(teacher.page.getByTestId("chosen-passage")).toContainText(passage.title);
  await teacher.page.getByRole("button", { name: "Start reading for the class" }).click();
  await expect(teacher.page).toHaveURL(/\/teach\/live\/\d+$/);
  const assignmentId = Number(teacher.page.url().split("/").pop());
  const row = (name: string) => teacher.page.getByTestId(`live-row-${name}`);
  await expect(row("Ali").getByTestId("live-status")).toHaveText("Not started");
  // The countdown ticks every second (not only when the poll brings new data, every 2.5 s).
  const timeLeft = teacher.page.getByLabel("Time left");
  const first = (await timeLeft.textContent())!;
  await expect(timeLeft).not.toHaveText(first, { timeout: 1_800 });

  // 4. Ali sees it on the home page and opens it. No answers or evidence in the page before submitting.
  await ali.page.goto("/");
  await ali.page.getByTestId("class-reading-banner").getByRole("link", { name: "Start reading" }).click();
  await expect(ali.page).toHaveURL(new RegExp(`/classes/reading/${assignmentId}$`));
  const html = await (await ali.context.request.get(`/classes/reading/${assignmentId}`)).text();
  expect(html).toContain(passage.paragraphs[0].text.slice(0, 40));
  expect(html).not.toMatch(/acceptedAnswers/);
  expect(html).not.toMatch(/\\?"answer\\?"\s*:/);
  expect(html).not.toMatch(/\\?"evidence\\?"\s*:/);

  // 5. Live: current question and answered count.
  await ali.page.locator('li[data-question="3"]').getByRole("radio", { name: "FALSE", exact: true }).click();
  await expect(row("Ali").getByTestId("live-status")).toHaveText("Reading", LIVE);
  await expect(row("Ali").getByTestId("live-question")).toContainText("Q3", LIVE);
  await expect(row("Ali").getByTestId("live-answered")).toHaveText(/^1\//, LIVE);

  // 6. Leaving the app is reported at once and counted; so is a focus loss (as a flag).
  await setHidden(ali.page, true);
  await expect(row("Ali").getByTestId("live-status")).toHaveText("Left the app", LIVE);
  await setHidden(ali.page, false);
  await expect(row("Ali").getByTestId("live-left")).toContainText("1×", LIVE);
  await setUnfocused(ali.page, true);
  await expect(row("Ali").getByTestId("live-status")).toHaveText("Focus lost", LIVE);
  await setUnfocused(ali.page, false);
  await expect(row("Ali").getByTestId("live-focus")).toContainText("1×", LIVE);
  await expect(teacher.page.getByTestId("live-events")).toContainText("Ali left the app at Q3");

  // 7. The tutor stays closed until Ali submits; then Ali sees feedback and the teacher sees the score.
  await expect(ali.page.getByRole("button", { name: /Ask the tutor/ })).toHaveCount(0);
  await ali.page.getByRole("button", { name: "Check answers" }).click();
  await ali.page.getByRole("button", { name: /Submit with \d+ unanswered/ }).click();
  await expect(ali.page.getByTestId("score")).toHaveText("0/16");
  await expect(row("Ali").getByTestId("live-status")).toHaveText("Submitted", LIVE);

  // 8. Class analysis: heatmap, hardest question with who got it wrong, student report with the error log.
  await teacher.page.goto(classUrl);
  // While the reading runs, the class page offers the live view and ending it.
  await expect(teacher.page.getByRole("link", { name: "Open the live view" })).toBeVisible();
  await expect(teacher.page.getByRole("button", { name: "End reading" })).toBeVisible();
  await expect(teacher.page.getByTestId("class-heatmap")).toContainText("Ali");
  await expect(teacher.page.getByTestId("hardest-questions")).toContainText("Q3");
  await expect(teacher.page.getByTestId("hardest-questions")).toContainText("wrong: Ali");
  await teacher.page.getByTestId("class-heatmap").getByRole("link", { name: "Ali" }).click();
  await expect(teacher.page.getByTestId("student-name")).toHaveText("Ali");
  await expect(teacher.page.getByTestId("student-mistakes")).toContainText("Answered: FALSE");
  await expect(teacher.page.getByText("left the app 1×")).toBeVisible();

  // 9. Who may see what.
  const studentUrl = teacher.page.url();
  // A student can't open teacher pages or the live data, even for their own class.
  await bea.page.goto(classUrl);
  await expect(bea.page).toHaveURL(/\/$/);
  await bea.page.goto(studentUrl);
  await expect(bea.page).toHaveURL(/\/$/);
  await bea.page.goto(`${classUrl}/start`);
  await expect(bea.page).toHaveURL(/\/$/);
  await bea.page.goto("/teach");
  await expect(bea.page).toHaveURL(/\/$/);
  await expect(bea.page.getByTestId("role-badge")).toHaveText("Student");
  expect((await bea.context.request.get(`/api/teach/live/${assignmentId}`)).status()).toBe(404);
  // Another teacher can't see this class, its students or its live view.
  const other = await make({ name: "Mr Demir", email: "demir@e2e.test", role: "teacher" });
  const secrets = ["Monday B2", code, "Ali", passage.title];
  await expectHidden(other.page, classUrl, secrets);
  await expectHidden(other.page, studentUrl, secrets);
  await expectHidden(other.page, `/teach/live/${assignmentId}`, secrets);
  await expectHidden(other.page, `${classUrl}/start`, ["Monday B2", code]);
  expect((await other.context.request.get(`/api/teach/live/${assignmentId}`)).status()).toBe(404);
  // A student outside the class can't open the reading or send signals for it.
  const cem = await make({ name: "Cem", email: "cem@e2e.test", role: "student" });
  await expectHidden(cem.page, `/classes/reading/${assignmentId}`, [passage.title, passage.paragraphs[0].text.slice(0, 40)]);
  const beat = await cem.context.request.post("/api/class/heartbeat", {
    data: { assignmentId, currentQuestion: 1, answered: 0, presence: "active" },
  });
  expect(beat.status()).toBe(409);
  // Signed-out requests get nothing.
  const anon = await browser.newContext({ baseURL });
  contexts.push(anon);
  expect((await anon.request.get(`/api/teach/live/${assignmentId}`)).status()).toBe(401);
  await (await anon.newPage()).goto(classUrl).then(async (r) => expect(r?.url()).toMatch(/\/login/));

  // 10. Ending the reading.
  await teacher.page.goto(`/teach/live/${assignmentId}`);
  await teacher.page.getByRole("button", { name: "End reading" }).click();
  await teacher.page.getByRole("button", { name: "End for everyone" }).click();
  await expect(teacher.page.getByText("Class reading (closed)")).toBeVisible();
  await bea.page.goto(`/classes/reading/${assignmentId}`);
  await expect(bea.page.getByRole("heading", { name: "This reading is closed" })).toBeVisible();

  for (const c of contexts) await c.close();
});

test("signal test page works without signing in", async ({ page }) => {
  await page.goto("/signal-test");
  await expect(page.getByRole("heading", { name: "Signal test" })).toBeVisible();
  await expect(page.getByTestId("signal-log")).toContainText("loaded");
  await setHidden(page, true);
  await expect(page.getByTestId("signal-log")).toContainText("left the app");
});

test("homework: students do it on their own time, the teacher sees who did and the week", async ({ browser }, testInfo) => {
  test.setTimeout(150_000);
  const baseURL = testInfo.project.use.baseURL!;
  const make = (u: { name: string; email: string; role: "student" | "teacher" }) => person(browser, baseURL, u);
  const teacher = await make({ name: "Mr Polat", email: "polat@e2e.test", role: "teacher" });
  await teacher.page.getByLabel("New class name").fill("Homework C1");
  await teacher.page.getByRole("button", { name: "Create class" }).click();
  const code = (await teacher.page.getByTestId("class-code").textContent())!.trim();
  const classUrl = teacher.page.url();
  const students = [];
  for (const [name, email] of [
    ["Ada", "hw-ada@e2e.test"],
    ["Bora", "hw-bora@e2e.test"],
    ["Cara", "hw-cara@e2e.test"],
  ]) {
    const s = await make({ name, email, role: "student" });
    await s.page.goto("/classes");
    await s.page.getByLabel("Class code").fill(code);
    await s.page.getByRole("button", { name: "Join" }).click();
    await expect(s.page.getByRole("status")).toContainText("You joined Homework C1");
    students.push(s);
  }
  const [ada, bora, cara] = students;

  // 1. The teacher sets homework: same passage picker, "Homework" with a due time (default: a week from now).
  await teacher.page.goto(classUrl);
  await teacher.page.getByRole("link", { name: "Set homework" }).click();
  await expect(teacher.page.getByRole("heading", { name: "Set homework" })).toBeVisible();
  await teacher.page.getByRole("combobox", { name: "Band" }).selectOption(String(passage.difficulty));
  await teacher.page.getByRole("radiogroup", { name: "Passage" }).getByText(passage.title).click();
  // A due time too soon is refused before sending.
  const due = teacher.page.getByLabel("Due");
  const weekLater = await due.inputValue();
  await due.fill("2020-01-01T10:00");
  await expect(teacher.page.getByRole("alert").filter({ hasText: "at least 10 minutes" })).toBeVisible();
  await expect(teacher.page.getByRole("button", { name: "Set homework" })).toBeDisabled();
  await due.fill(weekLater);
  await teacher.page.getByRole("button", { name: "Set homework" }).click();
  await expect(teacher.page.getByRole("status")).toContainText("Homework set");
  await expect(teacher.page.getByTestId("open-homework")).toContainText("0 of 3 submitted");
  // The class list shows it too, with who needs attention this week (nobody has practised yet).
  await teacher.page.goto("/teach");
  await expect(teacher.page.getByTestId("class-card-status")).toContainText("1 open homework");
  await expect(teacher.page.getByTestId("class-card-status")).toContainText("3 students need attention");

  // 2. Students see it; nothing runs until Start. The tutor and answers stay closed until they submit.
  await ada.page.goto("/");
  await expect(ada.page.getByTestId("class-reading-banner")).toContainText("homework");
  await ada.page.goto("/classes");
  await ada.page.getByTestId("pending-homework").getByRole("link", { name: "Open homework" }).click();
  await expect(ada.page.getByTestId("homework-start")).toContainText("20 minutes");
  const readingUrl = ada.page.url();
  const before = await (await ada.context.request.get(readingUrl)).text();
  expect(before).not.toContain(passage.paragraphs[0].text.slice(0, 40)); // no text before Start
  await ada.page.getByRole("button", { name: "Start now" }).click();
  await expect(ada.page.getByText(passage.paragraphs[0].text.slice(0, 40))).toBeVisible();
  await expect(ada.page.getByRole("button", { name: /Ask the tutor/ })).toHaveCount(0);
  await ada.page.locator('li[data-question="3"]').getByRole("radio", { name: "FALSE", exact: true }).click();
  await ada.page.getByRole("button", { name: "Check answers" }).click();
  await ada.page.getByRole("button", { name: /Submit with \d+ unanswered/ }).click();
  await expect(ada.page.getByTestId("score")).toHaveText("0/16");

  await bora.page.goto(readingUrl);
  await bora.page.getByRole("button", { name: "Start now" }).click();
  await bora.page.locator('li[data-question="3"]').getByRole("radio", { name: "NOT GIVEN", exact: true }).click();
  await bora.page.getByRole("button", { name: "Check answers" }).click();
  await bora.page.getByRole("button", { name: /Submit with \d+ unanswered/ }).click();
  await expect(bora.page.getByTestId("score")).toHaveText("1/16");

  // 3. Only two submissions: no class average yet, and never anyone's name or score.
  await ada.page.goto("/classes");
  await expect(ada.page.getByTestId("class-results")).toContainText("You: 0%");
  await expect(ada.page.getByTestId("class-average")).toHaveText("Class average after 3 submissions");
  expect(await ada.page.locator("body").innerText()).not.toContain("Bora");

  // 4. The teacher sees who did it and who has not started; the week sums it up.
  await teacher.page.goto(classUrl);
  await expect(teacher.page.getByTestId("open-homework")).toContainText("2 of 3 submitted");
  await expect(teacher.page.getByTestId("homework-not-submitted")).toContainText("Cara (not started)");
  await expect(teacher.page.getByTestId("week-row-Ada")).toContainText("1/1");
  await expect(teacher.page.getByTestId("week-row-Cara")).toContainText("No practice");

  // 5. The teacher ends it: Cara missed it and can no longer start it.
  await teacher.page.getByTestId("open-homework").getByRole("link", { name: "Details" }).click();
  await expect(teacher.page.getByTestId("homework-due")).toContainText("Due");
  await expect(teacher.page.getByTestId("live-row-Bora").getByTestId("live-status")).toHaveText("Submitted");
  await teacher.page.getByRole("button", { name: "End homework now" }).click();
  await teacher.page.getByRole("button", { name: "End for everyone" }).click();
  await expect(teacher.page.getByTestId("live-row-Cara").getByTestId("live-status")).toHaveText("Missed");
  await cara.page.goto(readingUrl);
  await expect(cara.page.getByRole("heading", { name: "This homework is closed" })).toBeVisible();
  await teacher.page.goto(classUrl);
  await expect(teacher.page.getByTestId("week-row-Cara")).toContainText("Missed homework");
  await Promise.all([teacher, ada, bora, cara].map((p) => p.context.close()));
});
