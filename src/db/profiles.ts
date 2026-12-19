import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { Db } from "./client";
import { classes, classMembers, users, type Role } from "./schema";

/**
 * Profiles (feature 36). Everyone has one and edits their own. Who may open someone else's profile: people who share a
 * class with them (the class's teacher and its students). Scores are never part of a profile; a student's target band
 * and exam date are shown only to the student and to their teachers.
 */

export const MAX_NAME = 60;
export const MAX_BIO = 300;
export const MAX_SCHOOL = 100;
/** Photos are shrunk in the browser to a 256 px JPEG; this bounds the stored data URL (about 120 KB of image). */
export const MAX_IMAGE_CHARS = 160_000;
const IMAGE_PREFIX = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

export class ProfileError extends Error {}

export type Profile = {
  id: string;
  name: string;
  image: string | null;
  role: Role;
  bio: string | null;
  /** Teachers only. */
  school: string | null;
  /** Students only, and only for the student and their teachers. */
  targetBand: number | null;
  examDate: string | null;
  /** Classes the viewer shares with this person (names), empty on one's own profile. */
  sharedClasses: string[];
  self: boolean;
};

/** Classes in which `a` and `b` meet: one teaches it and the other is a member, or both are members. */
async function sharedClasses(db: Db, a: string, b: string): Promise<{ name: string; teacherId: string }[]> {
  const ma = alias(classMembers, "ma");
  const mb = alias(classMembers, "mb");
  const both = await db
    .select({ id: classes.id, name: classes.name, teacherId: classes.teacherId })
    .from(classes)
    .innerJoin(ma, and(eq(ma.classId, classes.id), eq(ma.userId, a)))
    .innerJoin(mb, and(eq(mb.classId, classes.id), eq(mb.userId, b)));
  const taught = await db
    .select({ id: classes.id, name: classes.name, teacherId: classes.teacherId })
    .from(classes)
    .innerJoin(classMembers, eq(classMembers.classId, classes.id))
    .where(
      and(
        inArray(classes.teacherId, [a, b]),
        inArray(classMembers.userId, [a, b]),
        ne(classes.teacherId, classMembers.userId),
      ),
    );
  const seen = new Map<number, { name: string; teacherId: string }>();
  for (const c of [...both, ...taught]) seen.set(c.id, { name: c.name, teacherId: c.teacherId });
  return [...seen.values()].sort((x, y) => x.name.localeCompare(y.name));
}

/** A profile the viewer may open, or null (the same answer for "missing" and "not in your classes"). */
export async function getProfile(db: Db, viewerId: string, userId: string): Promise<Profile | null> {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) return null;
  const self = viewerId === userId;
  const shared = self ? [] : await sharedClasses(db, viewerId, userId);
  if (!self && shared.length === 0) return null;
  // A student's goals: for the student and for a teacher of one of their classes.
  const seesGoals = u.role === "student" && (self || shared.some((c) => c.teacherId === viewerId));
  return {
    id: u.id,
    name: u.displayName,
    image: u.image,
    role: u.role,
    bio: u.bio,
    school: u.role === "teacher" ? u.school : null,
    targetBand: seesGoals ? u.targetBand : null,
    examDate: seesGoals ? u.examDate : null,
    sharedClasses: shared.map((c) => c.name),
    self,
  };
}

const clean = (s: string | null | undefined, max: number) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
};

/** Saves the user's own profile. `image`: a data URL, null to remove the photo, or undefined to keep it. */
export async function updateProfile(
  db: Db,
  userId: string,
  input: { name: string; bio?: string | null; school?: string | null; image?: string | null },
): Promise<void> {
  const name = clean(input.name, MAX_NAME);
  if (!name) throw new ProfileError("Write your name.");
  const [u] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  if (!u) throw new ProfileError("Account not found.");
  if (input.image !== undefined && input.image !== null) {
    if (input.image.length > MAX_IMAGE_CHARS || !IMAGE_PREFIX.test(input.image)) throw new ProfileError("Use a JPEG, PNG or WebP photo.");
  }
  // Bio keeps its line breaks (only trimmed); names and schools are one line.
  const bio = (input.bio ?? "").trim().slice(0, MAX_BIO) || null;
  await db
    .update(users)
    .set({
      displayName: name,
      bio,
      school: u.role === "teacher" ? clean(input.school, MAX_SCHOOL) : null,
      ...(input.image !== undefined ? { image: input.image } : {}),
    })
    .where(eq(users.id, userId));
}

export type Person = { id: string; name: string; image: string | null };

/** For a student's class list: each class's teacher and classmates (names and photos only, never scores). */
export async function classPeople(db: Db, studentId: string): Promise<{ classId: number; teacher: Person; classmates: Person[] }[]> {
  const mine = await db
    .select({ classId: classes.id, teacherId: users.id, teacherName: users.displayName, teacherImage: users.image })
    .from(classMembers)
    .innerJoin(classes, eq(classes.id, classMembers.classId))
    .innerJoin(users, eq(users.id, classes.teacherId))
    .where(eq(classMembers.userId, studentId));
  if (mine.length === 0) return [];
  const members = await db
    .select({ classId: classMembers.classId, id: users.id, name: users.displayName, image: users.image })
    .from(classMembers)
    .innerJoin(users, eq(users.id, classMembers.userId))
    .where(and(inArray(classMembers.classId, mine.map((m) => m.classId)), ne(classMembers.userId, studentId)))
    .orderBy(asc(users.displayName));
  return mine.map((m) => ({
    classId: m.classId,
    teacher: { id: m.teacherId, name: m.teacherName, image: m.teacherImage },
    classmates: members.filter((x) => x.classId === m.classId).map(({ id, name, image }) => ({ id, name, image })),
  }));
}
