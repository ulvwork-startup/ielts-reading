import { getDb } from "@/db/client";
import { getUploadOriginal } from "@/db/uploads";
import { getAuth } from "@/lib/auth/auth";

/**
 * The original file of an upload, for the side-by-side check. Owner only; anyone else gets 404 (same as missing).
 * Never cached: the file is deleted when the passage is published.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await getAuth().api.getSession({ headers: req.headers });
  if (!s) return new Response("Sign in first.", { status: 401 });
  const id = Number((await ctx.params).id);
  const file = Number.isInteger(id) ? await getUploadOriginal(getDb(), s.user.id, id) : null;
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.mimeType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
