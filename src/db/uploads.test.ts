import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuth, type Auth } from "@/lib/auth/auth";
import type { Passage } from "@/lib/content/schema";
import { validatePassage } from "@/lib/content/validate";
import { createMockTutor } from "@/lib/tutor/tutor";
import { MOCK_QUESTIONS, MOCK_READ } from "@/lib/upload/models";
import { createClass, joinClass, setHomework, startAssignment } from "./classes";
import { createDb, type Db } from "./client";
import { coachHistory } from "./coach";
import { getPassageBySlug, listPassages } from "./content";
import { groupRefs } from "./lessons";
import { runMigrations } from "./migrate";
import { startMock } from "./mock";
import { paraphraseRound } from "./paraphrase";
import { bankItems, calibrateBank } from "./placement";
import { listMistakes, mistakeCounts, recordAttempt } from "./practice";
import { getLevel, levelHistory, recommendPassages, setLevel } from "./progress";
import { passages, questions, skillScores } from "./schema";
import { seed } from "./seed";
import { readingMaterial, scanRound, skimRound } from "./speed";
import { askTutor, tutorHistory } from "./tutor";
import {
  canReadPassage,
  createUpload,
  deleteUpload,
  draftProblems,
  getReadablePassage,
  getUpload,
  getPassageFile,
  getUploadOriginal,
  insertUploadedPassage,
  listUploads,
  ownUploadedPassages,
  publishUpload,
  saveUploadQuestions,
  saveUploadText,
  UploadError,
} from "./uploads";
import { lookupInPassage } from "./vocab";

let dir: string;
let db: Db;
let auth: Auth;
let owner: string;
let other: string;
let teacher: string;
let otherTeacher: string;
let classmate: string;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "ielts-uploads-test-"));
  db = createDb(`file:${path.join(dir, "test.db").replace(/\\/g, "/")}`);
  await runMigrations(db);
  await seed(db, { includeBank: true }); // the mock test needs the full bank
  auth = createAuth(db);
  owner = await signUp("Owner", "student");
  other = await signUp("Other", "student");
  teacher = await signUp("Teacher", "teacher");
  otherTeacher = await signUp("Otherteacher", "teacher");
  classmate = await signUp("Classmate", "student");
});

afterAll(() => {
  db.$client.close();
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch {
    /* temp folder only */
  }
});

async function signUp(name: string, role: "student" | "teacher") {
  const res = await auth.api.signUpEmail({ body: { name, email: `${name.toLowerCase()}@example.test`, password: "test-password-1", role } });
  return res.user.id;
}

/**
 * A passage that breaks the IELTS rules and our content contract on purpose: questions copy the text word for
 * word, an evidence quote is not in the text, a NOT GIVEN item has evidence, numbering starts at 5, and the
 * text has odd spacing. An uploaded passage must still be stored exactly as given.
 */
const ODD_TEXT = "Bees  are   busy.  They fly far, and this sentence is copied straight into the question below without any change at all.";
function rulebreaker(slug: string) {
  return {
    slug,
    title: "My workbook page",
    paragraphs: [
      { label: "A", text: ODD_TEXT },
      { label: "B", text: "Second paragraph, typed by the student." },
    ],
    questionGroups: [
      {
        type: "true_false_not_given" as const,
        instructions: "TFNG",
        items: [
          {
            number: 5,
            skill: "detail" as const,
            statement: "They fly far, and this sentence is copied straight into the question below without any change at all.",
            answer: "TRUE" as const,
            evidence: [{ paragraph: "A", quote: "this quote is NOT in the text" }],
          },
          {
            number: 6,
            skill: "detail" as const,
            statement: "Bees sleep at noon.",
            answer: "NOT_GIVEN" as const,
            evidence: [{ paragraph: "B", quote: "Second paragraph" }],
          },
        ],
      },
    ],
  };
}

let slug: string;
let passageId: number;

describe("storing an uploaded passage (no validation, no changes)", () => {
  it("would fail the shared-bank rules, but is stored as given", async () => {
    const input = rulebreaker("own-rulebreaker1");
    // The same content as a bank passage breaks several rules...
    const asBank: Passage = { ...input, track: "academic", difficulty: 6, topic: "x", source: "original" };
    expect(validatePassage(asBank).length).toBeGreaterThan(2);
    // ...but as an upload it is stored without complaint.
    passageId = await insertUploadedPassage(db, owner, input);
    slug = input.slug;
    const [row] = await db.select().from(passages).where(eq(passages.id, passageId));
    expect(row.status).toBe("private");
    expect(row.source).toBe("uploaded");
    expect(row.ownerUserId).toBe(owner);
    expect(row.difficulty).toBeNull();
    expect(row.track).toBeNull();
    expect(row.paragraphs).toEqual(input.paragraphs); // byte for byte, spacing included
    expect(row.paragraphs[0].text).toBe(ODD_TEXT);
    const stored = await getReadablePassage(db, slug, owner);
    expect(stored?.questionGroups).toEqual(input.questionGroups); // evidence, numbering and wording untouched
    expect(row.lexicalProfile).not.toBeNull(); // vocabulary profile is still computed
  });

  it("only refuses what would break the app (no questions, duplicate numbers)", async () => {
    const none = { ...rulebreaker("own-none"), questionGroups: [] };
    await expect(insertUploadedPassage(db, owner, none)).rejects.toThrow();
    const dup = rulebreaker("own-dup");
    dup.questionGroups[0].items[1].number = 5;
    await expect(insertUploadedPassage(db, owner, dup)).rejects.toThrow(/appears twice/);
  });
});

describe("private passages stay out of every shared query", () => {
  it("is not in the library, review list, bank getter or bank export", async () => {
    expect((await listPassages(db)).some((p) => p.slug === slug)).toBe(false);
    expect((await listPassages(db, { status: "all" })).some((p) => p.slug.startsWith("own-"))).toBe(false);
    expect(await getPassageBySlug(db, slug)).toBeNull();
    expect(await getPassageBySlug(db, slug, { includeUnapproved: true })).toBeNull();
  });

  it("is not used by placement, lessons, mock, speed, paraphrase, recommendations or calibration", async () => {
    expect((await bankItems(db)).some((i) => i.slug.startsWith("own-"))).toBe(false);
    expect((await groupRefs(db)).some((g) => g.slug.startsWith("own-"))).toBe(false);
    expect((await groupRefs(db, "true_false_not_given")).some((g) => g.slug.startsWith("own-"))).toBe(false);
    for (let s = 1; s <= 8; s++) {
      expect((await readingMaterial(db, owner, s))?.slug.startsWith("own-") ?? false).toBe(false);
      for (const d of await skimRound(db, owner, { seed: s })) expect(d.title).not.toBe("My workbook page");
      for (const d of await scanRound(db, owner, { seed: s })) expect(d.title).not.toBe("My workbook page");
      for (const d of await paraphraseRound(db, owner, { seed: s })) expect(JSON.stringify(d)).not.toContain(ODD_TEXT.slice(0, 20));
    }
    await setLevel(db, owner, 6);
    expect((await recommendPassages(db, owner, { level: 6, limit: 50 })).some((r) => r.slug.startsWith("own-"))).toBe(false);
    const mock = await startMock(db, owner, { seed: 3 });
    expect(mock.passages.some((p) => p.slug.startsWith("own-"))).toBe(false);
    const before = await db.select({ d: questions.difficulty }).from(questions).innerJoin(passages, eq(passages.id, passageId));
    await calibrateBank(db, { minResponses: 1 });
    const after = await db.select({ d: questions.difficulty }).from(questions).innerJoin(passages, eq(passages.id, passageId));
    expect(after).toEqual(before);
  });

  it("answers on it never move the level path, skill map or coach, but mistakes are kept", async () => {
    const before = { history: await levelHistory(db, owner), skills: await db.select().from(skillScores).where(eq(skillScores.userId, owner)) };
    const res = await recordAttempt(db, owner, {
      slug,
      responses: { 5: "FALSE", 6: "NOT_GIVEN" },
      confidence: {},
      timeMs: {},
      startedAt: Date.now() - 60_000,
    });
    expect(res.score).toBe(1);
    expect(res.levelChange ?? null).toBeNull();
    expect(await levelHistory(db, owner)).toEqual(before.history);
    expect(await db.select().from(skillScores).where(eq(skillScores.userId, owner))).toEqual(before.skills);
    expect((await coachHistory(db, owner)).some((h) => h.slug === slug)).toBe(false);
    expect(await getLevel(db, owner)).toBe(6);
    // The error log still works for the owner (feature 13).
    const mistakes = await listMistakes(db, owner);
    expect(mistakes.some((m) => m.passageSlug === slug && m.number === 5)).toBe(true);
    expect((await mistakeCounts(db, owner, new Date(Date.now() + 2 * 86_400_000))).due).toBeGreaterThan(0);
  });
});

describe("only the owner and the classes it is assigned to can open it", () => {
  it("is invisible to another learner through every path", async () => {
    expect(await getReadablePassage(db, slug, other)).toBeNull();
    expect(await canReadPassage(db, { id: passageId, status: "private", ownerUserId: owner }, other)).toBe(false);
    await expect(recordAttempt(db, other, { slug, responses: { 5: "TRUE" }, confidence: {}, timeMs: {}, startedAt: Date.now() })).rejects.toThrow(
      /Unknown passage/,
    );
    await expect(
      askTutor(db, other, { slug, number: 5, question: "Help?" }, { chat: createMockTutor(), model: "mock/tutor" }),
    ).rejects.toThrow(/Unknown passage/);
    expect(await tutorHistory(db, other, slug, 5)).toEqual([]);
    expect(await lookupInPassage(db, other, { slug, paragraph: "A", offset: 0 })).toBeNull();
    expect((await listMistakes(db, other)).some((m) => m.passageSlug === slug)).toBe(false);
    // The owner can use the tutor and tap-a-word on it.
    expect(await lookupInPassage(db, owner, { slug, paragraph: "A", offset: 0 })).not.toBeNull();
    const reply = await askTutor(db, owner, { slug, number: 6, question: "Where do I look?" }, { chat: createMockTutor(), model: "mock/tutor" });
    expect(reply.reply.length).toBeGreaterThan(0);
  });

  it("drafts and original files are the owner's only", async () => {
    const id = await createUpload(db, owner, {
      questionsMode: "own",
      mimeType: "image/png",
      original: Buffer.from("fake").toString("base64"),
      title: MOCK_READ.title,
      paragraphs: MOCK_READ.paragraphs,
      questionGroups: MOCK_QUESTIONS,
    });
    expect(await getUpload(db, other, id)).toBeNull();
    expect(await getUploadOriginal(db, other, id)).toBeNull();
    expect((await getUploadOriginal(db, owner, id))?.mimeType).toBe("image/png");
    expect(await listUploads(db, other)).toEqual([]);
    await expect(saveUploadText(db, other, id, { title: "x", paragraphs: ["x"], confirm: true })).rejects.toThrow(UploadError);
    await expect(publishUpload(db, other, id)).rejects.toThrow(UploadError);
    await expect(deleteUpload(db, other, id)).rejects.toThrow(UploadError);
  });

  it("a teacher assigns their own upload; class students can read it, others cannot", async () => {
    const t = await insertUploadedPassage(db, teacher, rulebreaker("own-teacherpage"));
    expect(t).toBeGreaterThan(0);
    expect((await ownUploadedPassages(db, teacher)).map((p) => p.slug)).toEqual(["own-teacherpage"]);
    expect(await ownUploadedPassages(db, otherTeacher)).toEqual([]);
    // Another teacher cannot start a reading with it, nor can the teacher use a student's private passage.
    const otherClass = await createClass(db, otherTeacher, "Other class");
    await expect(startAssignment(db, otherTeacher, { classId: otherClass.id, slug: "own-teacherpage", minutes: 10 })).rejects.toThrow(/Passage not found/);
    const cls = await createClass(db, teacher, "My class");
    await expect(startAssignment(db, teacher, { classId: cls.id, slug, minutes: 10 })).rejects.toThrow(/Passage not found/);

    await joinClass(db, classmate, cls.code);
    expect(await getReadablePassage(db, "own-teacherpage", classmate)).toBeNull(); // not before it is assigned
    await startAssignment(db, teacher, { classId: cls.id, slug: "own-teacherpage", minutes: 10 });
    const seen = await getReadablePassage(db, "own-teacherpage", classmate);
    expect(seen?.title).toBe("My workbook page");
    expect(await getReadablePassage(db, "own-teacherpage", other)).toBeNull();
  });
});

describe("drafts to passages", () => {
  it("path 1: book questions are checked only for what the app needs, then published privately", async () => {
    const id = await createUpload(db, owner, {
      questionsMode: "own",
      mimeType: "image/png",
      original: "AAAA",
      title: MOCK_READ.title,
      paragraphs: MOCK_READ.paragraphs,
      questionGroups: [{ ...MOCK_QUESTIONS[0], answer: "" }],
    });
    await expect(publishUpload(db, owner, id)).rejects.toThrow(/Confirm the text/);
    await saveUploadText(db, owner, id, { title: MOCK_READ.title, paragraphs: MOCK_READ.paragraphs, confirm: true });
    const draft = (await getUpload(db, owner, id))!;
    expect(draftProblems({ ...draft })).toContain("Question 1: add the answer.");
    await saveUploadQuestions(db, owner, id, MOCK_QUESTIONS);
    const ready = (await getUpload(db, owner, id))!;
    expect(draftProblems(ready)).toEqual([]);
    const s = await publishUpload(db, owner, id);
    expect(s).toMatch(/^own-[a-f0-9]{18}$/);
    const p = (await getReadablePassage(db, s, owner))!;
    expect(p.questionsOrigin).toBe("own");
    expect(p.paragraphs.map((x) => x.text)).toEqual(MOCK_READ.paragraphs);
    // Evidence is optional and kept as typed.
    const evidenceCounts = p.questionGroups.flatMap((g) => g.items.map((i: { evidence: unknown[] }) => i.evidence.length));
    expect(evidenceCounts).toEqual([1, 0, 1]);
    // The original file is gone once published.
    expect(await getUploadOriginal(db, owner, id)).toBeNull();
    expect((await getUpload(db, owner, id))?.status).toBe("published");
  });

  it("deleting a published upload removes the passage and its history", async () => {
    const [u] = (await listUploads(db, owner)).filter((x) => x.status === "published");
    await deleteUpload(db, owner, u.id);
    expect(await getReadablePassage(db, u.slug!, owner)).toBeNull();
  });
});

describe("file passages: kept as the file, graded from a typed answer key (feature 35)", () => {
  it("starts at the answer key, keeps the file after publishing, and shows it only to its class", async () => {
    const pdf = Buffer.from("%PDF-1.4 fake").toString("base64");
    const id = await createUpload(db, teacher, { questionsMode: "file", mimeType: "application/pdf", original: pdf, title: "Book page", paragraphs: [], questionGroups: [] });
    expect((await getUpload(db, teacher, id))?.status).toBe("questions");
    expect(draftProblems((await getUpload(db, teacher, id))!)).toEqual(["Add at least one question."]);

    await saveUploadQuestions(db, teacher, id, [
      { kind: "tfng", answer: "FALSE", style: "letters", choices: 4, maxWords: 3 },
      { kind: "choice", answer: "C", style: "letters", choices: 4, maxWords: 3 },
      { kind: "words", answer: "glass / a glass", style: "letters", choices: 4, maxWords: 2 },
    ]);
    expect(draftProblems((await getUpload(db, teacher, id))!)).toEqual([]);
    const slug = await publishUpload(db, teacher, id);

    // The file stays (other uploads drop theirs on publish).
    expect(await getUploadOriginal(db, teacher, id)).not.toBeNull();
    const mine = await getReadablePassage(db, slug, teacher);
    expect(mine).toMatchObject({ questionsOrigin: "file", fileType: "application/pdf" });
    expect(mine?.questionGroups.flatMap((g) => g.items.map((i) => i.number))).toEqual([1, 2, 3]);
    expect((await getPassageFile(db, slug, teacher))?.bytes.toString()).toBe("%PDF-1.4 fake");

    const cls = await createClass(db, teacher, "File class");
    const student = await signUp("Filestudent", "student");
    await joinClass(db, student, cls.code);
    expect(await getPassageFile(db, slug, student)).toBeNull(); // not before it is assigned
    const hw = await setHomework(db, teacher, { classId: cls.id, slug, minutes: 20, dueAt: Date.now() + 60 * 60_000 });
    if (!hw.ok) throw new Error(hw.error);
    expect(await getPassageFile(db, slug, student)).not.toBeNull();
    expect(await getPassageFile(db, slug, other)).toBeNull();
    expect(await getPassageFile(db, slug, otherTeacher)).toBeNull();
  });
});
