/**
 * Where to go after signing in: only a path on this site, so a crafted link can't send people elsewhere.
 * Resolved the way the browser will do it ("/\\host" and "/<tab>/host" are other sites too), not by looking at the text.
 */
export function safeNext(value: string | null): string {
  if (!value?.startsWith("/")) return "/";
  try {
    const base = "http://same.site";
    const url = new URL(value, base);
    // "/.//host" is same-site here but comes out as "//host", which is not.
    if (url.origin !== base || url.pathname.startsWith("//")) return "/";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/";
  }
}
