import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuth, type Auth } from "@/lib/auth/auth";
import { createClass, joinClass } from "./classes";
import { createDb, type Db } from "./client";
import { runMigrations } from "./migrate";
import { classPeople, getProfile, ProfileError, updateProfile } from "./profiles";
import { users } from "./schema";

let dir: string;
let db: Db;
let auth: Auth;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "ielts-profiles-test-"));
  db = createDb(`file:${path.join(dir, "test.db").replace(/\\/g, "/")}`);
  await runMigrations(db);
  auth = createAuth(db);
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

const PHOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";

describe("profiles (feature 36)", () => {
  it("everyone edits their own; only people who share a class can open it; goals only for the student and their teachers", async () => {
    const teacher = await signUp("Tara", "teacher");
    const otherTeacher = await signUp("Omar", "teacher");
    const ana = await signUp("Ana", "student");
    const ben = await signUp("Ben", "student");
    const stranger = await signUp("Sam", "student");
    await db.update(users).set({ targetBand: 7, examDate: "2027-03-01" }).where(eq(users.id, ana));

    await updateProfile(db, teacher, { name: " Ms  Tara ", bio: "IELTS teacher.", school: "Baku High", image: PHOTO });
    await updateProfile(db, ana, { name: "Ana", bio: "Line one\nline two", school: "ignored for students" });
    await expect(updateProfile(db, ana, { name: "  " })).rejects.toBeInstanceOf(ProfileError);
    await expect(updateProfile(db, ana, { name: "Ana", image: "javascript:alert(1)" })).rejects.toBeInstanceOf(ProfileError);

    const cls = await createClass(db, teacher, "Group A");
    await joinClass(db, ana, cls.code);
    await joinClass(db, ben, cls.code);

    const own = (await getProfile(db, ana, ana))!;
    expect(own).toMatchObject({ self: true, bio: "Line one\nline two", school: null, targetBand: 7, examDate: "2027-03-01" });

    // The teacher sees the student's goals; a classmate sees name, photo and bio only.
    expect(await getProfile(db, teacher, ana)).toMatchObject({ targetBand: 7, sharedClasses: ["Group A"] });
    const byClassmate = (await getProfile(db, ben, ana))!;
    expect(byClassmate).toMatchObject({ name: "Ana", targetBand: null, examDate: null });
    expect(await getProfile(db, ana, teacher)).toMatchObject({ name: "Ms Tara", school: "Baku High", image: PHOTO });

    // Nobody outside the class.
    expect(await getProfile(db, stranger, ana)).toBeNull();
    expect(await getProfile(db, otherTeacher, ana)).toBeNull();
    expect(await getProfile(db, ana, otherTeacher)).toBeNull();
    expect(await getProfile(db, ana, "missing")).toBeNull();

    const people = await classPeople(db, ana);
    expect(people).toEqual([{ classId: cls.id, teacher: { id: teacher, name: "Ms Tara", image: PHOTO }, classmates: [{ id: ben, name: "Ben", image: null }] }]);
    expect(JSON.stringify(people)).not.toMatch(/targetBand|score/);
  });
});
