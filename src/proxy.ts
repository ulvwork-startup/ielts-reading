import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic check only (no database): visitors without a session cookie go to the sign-in page.
 * The home page is public: signed-out visitors see the landing page there, signed-in users their dashboard.
 * Every page and Server Action still checks the session itself (src/lib/auth/session.ts).
 */
const PUBLIC = ["/login", "/signup", "/signal-test", "/offline"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/" || PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  if (getSessionCookie(request)) return NextResponse.next();
  const url = new URL("/login", request.url);
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  // Not for API routes (they answer 401 themselves), Next.js assets or files in public/.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icons|.*\\.(?:png|svg|ico|webp|json|txt)$).*)"],
};
