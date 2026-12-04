"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { closeAssignment, createClass, startAssignment } from "@/db/classes";
import { requireTeacher } from "@/lib/auth/session";

export async function createClassAction(form: FormData): Promise<void> {
  const teacher = await requireTeacher();
  const name = z.string().trim().min(1).max(80).parse(form.get("name"));
  const c = await createClass(getDb(), teacher.id, name);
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

export async function closeAssignmentAction(form: FormData): Promise<void> {
  const teacher = await requireTeacher();
  const id = z.coerce.number().int().positive().parse(form.get("assignmentId"));
  await closeAssignment(getDb(), teacher.id, id);
  redirect(`/teach/live/${id}`);
}
