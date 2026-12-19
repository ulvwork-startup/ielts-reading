import { getDb } from "@/db/client";
import { getPassageFile } from "@/db/uploads";
import { getAuth } from "@/lib/auth/auth";

/**
 * The file of a file passage (feature 35): the uploader and students of a class it was assigned to (same rule as
 * the passage text, getReadablePassage). Anyone else gets 404, the same as a missing file. Never cached
 * (public/sw.js only caches GET pages under /passages/ and /library/, and never own-* passages).
 */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const s = await getAuth().api.getSession({ headers: req.headers });
  if (!s) return new Response("Sign in first.", { status: 401 });
  const file = await getPassageFile(getDb(), (await ctx.params).slug, s.user.id);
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
