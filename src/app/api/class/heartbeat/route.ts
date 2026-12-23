import { z } from "zod";
import { getDb } from "@/db/client";
import { getStudentAssignment, recordHeartbeat } from "@/db/classes";
import { getAuth } from "@/lib/auth/auth";
import { PRESENCES } from "@/lib/classroom/classroom";

const Beat = z.object({
  assignmentId: z.number().int().positive(),
  currentQuestion: z.number().int().min(1).max(200).nullable(),
  answered: z.number().int().min(0).max(200),
  presence: z.enum(PRESENCES),
});

/**
 * Live signal from a student's class reading (every ~2.5 s, and at once when the page is hidden or
 * loses focus). Plain POST so navigator.sendBeacon can deliver it while the page is going away.
 */
export async function POST(req: Request) {
  const s = await getAuth().api.getSession({ headers: req.headers });
  if (!s) return Response.json({ ok: false }, { status: 401 });
  const parsed = Beat.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false }, { status: 400 });
  const { assignmentId, ...beat } = parsed.data;
  const ok = await recordHeartbeat(getDb(), s.user.id, assignmentId, beat);
  if (ok) return Response.json({ ok });
  // Tell a student who is still answering that the teacher ended it, so their answers are sent now.
  const a = await getStudentAssignment(getDb(), s.user.id, assignmentId);
  return Response.json({ ok, ended: a?.status === "closed" && !a.submitted }, { status: 409 });
}
