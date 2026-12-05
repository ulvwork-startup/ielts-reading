/**
 * Captures screenshots of the main pages from the demo database, for design before/after comparison.
 *
 * Needs a running server on the demo DB (`npm run demo:seed`, `npm run build`, then the `web-demo`
 * launch config on :3300). Only opens pages with GET; never clicks buttons that start sessions or tests.
 *
 *   npx tsx scripts/capture-screens.ts <out-folder> [baseUrl]
 *   e.g. npx tsx scripts/capture-screens.ts data/keep/design/before   (data/keep/ is git-ignored: ~30 MB per set)
 */
import { createClient } from "@libsql/client";
import { chromium, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const out = process.argv[2];
const base = process.argv[3] ?? "http://localhost:3300";
if (!out) throw new Error("usage: capture-screens.ts <out-folder> [baseUrl]");

// Local demo accounts from docs/DEMO.md (exist only in data/demo.db).
const PASSWORD = "demo-password-1";
const STUDENT = "learner@demo.test";
const TEACHER = "teacher@demo.test";

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

async function ids() {
  const db = createClient({ url: "file:data/demo.db" });
  const one = async (sql: string, args: (string | number)[] = []) => (await db.execute({ sql, args })).rows[0];
  const passage = await one("select slug from passages where status = 'approved' and difficulty between 6 and 6.5 order by id limit 1");
  const klass = await one("select c.id from classes c join users u on u.id = c.teacher_id where u.email = ?", [TEACHER]);
  const student = await one("select id from users where email = ?", [STUDENT]);
  const reading = await one("select id from class_assignments where class_id = ? order by id desc limit 1", [klass.id as number]);
  return { slug: passage.slug as string, classId: klass.id as number, studentId: student.id as string, readingId: reading.id as number };
}

async function signIn(browser: Browser, email: string, viewport: { width: number; height: number }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, colorScheme: "light" });
  const page = await ctx.newPage();
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByTestId("user-menu").waitFor();
  return page;
}

async function shoot(page: Page, path: string, name: string) {
  await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: true });
  console.log(`${name}  ${path}${overflow > 0 ? `  OVERFLOW ${overflow}px` : ""}`);
}

async function main() {
  mkdirSync(out, { recursive: true });
  const { slug, classId, studentId, readingId } = await ids();
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "msedge" });

  const studentPages: [string, string][] = [
    ["/", "today"],
    ["/practice", "practice-hub"],
    [`/passages/${slug}`, "reading-screen"],
    ["/passages", "passages"],
    ["/progress", "progress"],
    ["/words", "words"],
    ["/lessons", "lessons"],
    ["/lessons/true_false_not_given", "lesson-tfng"],
    ["/skills", "skills"],
    ["/path", "path"],
    ["/plan", "plan"],
    ["/mock", "mock"],
    ["/library", "library"],
    ["/mistakes", "mistakes"],
    ["/classes", "classes"],
  ];
  for (const [vp, label] of [[PHONE, "phone"], [DESKTOP, "desktop"]] as const) {
    const page = await signIn(browser, STUDENT, vp);
    for (const [path, name] of studentPages) await shoot(page, path, `student-${label}-${name}`);
    await page.context().close();
  }

  const teacherPages: [string, string][] = [
    ["/teach", "teach"],
    [`/teach/classes/${classId}`, "class"],
    [`/teach/classes/${classId}/start`, "start-reading"],
    [`/teach/classes/${classId}/students/${studentId}`, "student-report"],
    [`/teach/live/${readingId}`, "live-reading"],
  ];
  const teacher = await signIn(browser, TEACHER, DESKTOP);
  for (const [path, name] of teacherPages) await shoot(teacher, path, `teacher-desktop-${name}`);
  await teacher.context().close();

  const guest = await (await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2 })).newPage();
  await shoot(guest, "/login", "guest-phone-login");
  await shoot(guest, "/signup", "guest-phone-signup");

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
