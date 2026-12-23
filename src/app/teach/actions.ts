"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { closeAssignment, createClass, setHomework, startAssignment } from "@/db/classes";
import { requireTeacher } from "@/lib/auth/session";

export async function createClassAction(form: FormData): Promise<void> {
  const teacher = await requireTeacher();
  const name = z.string().trim().min(1).max(80).safeParse(form.get("name"));
  // The form already asks for at least one visible character; this is a form sent without it.
  if (!name.success) redirect("/teach");
  const c = await createClass(getDb(), teacher.id, name.data);
  redirect(`/teach/classes/${c.id}`);
}

export async function startAssignmentAction(form: FormData): Promise<void> {
  const teacher = await requireTeacher();
  const p = z
    .object({
      classId: z.coerce.number().int().positive(),
      slug: z.string().regex(/^[a-z0-9-]+$/),
      minutes: z.coerce.number().int().min(5).max(90),
    })
    .parse({ classId: form.get("classId"), slug: form.get("slug"), minutes: form.get("minutes") });
  const a = await startAssignment(getDb(), teacher.id, p);
  redirect(`/teach/live/${a.id}`);
}

/** Homework (feature 31): the browser sends the due time as epoch ms (it knows the teacher's time zone). */
export async function setHomeworkAction(form: FormData): Promise<void> {
  const teacher = await requireTeacher();
  const p = z
    .object({
      classId: z.coerce.number().int().positive(),
      slug: z.string().regex(/^[a-z0-9-]+$/),
      minutes: z.coerce.number().int().min(5).max(90),
      dueAt: z.coerce.number().int().positive(),
    })
    .parse({ classId: form.get("classId"), slug: form.get("slug"), minutes: form.get("minutes"), dueAt: form.get("dueAt") });
  const r = await setHomework(getDb(), teacher.id, p);
  // The form checks the due time with the same rule first, so this only fails for a tampered or stale form.
  if (!r.ok) throw new Error(r.error);
  redirect(`/teach/classes/${p.classId}?homework=${r.id}`);
}

export async function closeAssignmentAction(form: FormData): Promise<void> {
  const teacher = await requireTeacher();
  const id = z.coerce.number().int().positive().parse(form.get("assignmentId"));
  await closeAssignment(getDb(), teacher.id, id);
  redirect(`/teach/live/${id}`);
}
