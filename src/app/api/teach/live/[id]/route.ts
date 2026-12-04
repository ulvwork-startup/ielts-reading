import { getDb } from "@/db/client";
import { liveView } from "@/db/classes";
import { getAuth } from "@/lib/auth/auth";

/** Live state of a class reading for its teacher (polled every ~2.5 s by the live page). */
export async function GET(req: Request, ctx: RouteContext<"/api/teach/live/[id]">) {
  const s = await getAuth().api.getSession({ headers: req.headers });
  if (!s) return Response.json({ error: "Sign in" }, { status: 401 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "Not found" }, { status: 404 });
  // liveView checks that this teacher owns the class; anyone else gets 404 (no hint that it exists).
  const view = await liveView(getDb(), s.user.id, id);
  if (!view) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(view, { headers: { "Cache-Control": "no-store" } });
}
