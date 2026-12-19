import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BrandMark } from "@/components/shell/icons";
import { MainNav, TabBar } from "@/components/shell/main-nav";
import { THEME_SCRIPT, ThemeToggle } from "@/components/shell/theme-toggle";
import { OfflineBanner, ServiceWorker } from "@/components/pwa/service-worker";
import { getDb } from "@/db/client";
import { dueCount } from "@/db/vocab";
import { currentUser } from "@/lib/auth/session";
import { UserMenu } from "@/components/auth/user-menu";
import "./globals.css";

// Bricolage Grotesque (SIL Open Font License 1.1), latin subset, variable opsz/wdth/wght; self-hosted so
// builds and offline pages do not depend on Google Fonts.
const uiSans = localFont({
  src: "./fonts/bricolage-grotesque-latin.woff2",
  variable: "--font-ui",
  weight: "200 800",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});
// Newsreader (SIL Open Font License 1.1) for passages, latin subset, variable opsz/wght, self-hosted too.
const readingSerif = localFont({
  src: [
    { path: "./fonts/newsreader-latin-normal.woff2", style: "normal" },
    { path: "./fonts/newsreader-latin-italic.woff2", style: "italic" },
  ],
  variable: "--font-reading-serif",
  weight: "200 800",
  display: "swap",
  fallback: ["Georgia", "serif"],
});

export const metadata: Metadata = {
  title: { default: "IELTS Reading Trainer", template: "%s · IELTS Reading Trainer" },
  description: "Step-by-step, research-based practice for the IELTS Reading test.",
  icons: { icon: "/favicon.ico", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "IELTS Reading", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f3" },
    { media: "(prefers-color-scheme: dark)", color: "#17181c" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${uiSans.variable} ${readingSerif.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Applies the saved day/night choice before first paint (no flash). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <header className="sticky top-0 z-40 border-b border-line bg-bg">
          <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5 rounded-lg text-ink" aria-label="IELTS Reading Trainer, home">
              <BrandMark />
              <span className="text-[15px] font-semibold tracking-tight">
                IELTS Reading <span className="font-normal text-muted">Trainer</span>
              </span>
            </Link>
            <div className="flex items-center gap-1 sm:gap-2">
              <ThemeToggle />
              <Suspense fallback={<div className="h-10 w-10 rounded-full bg-surface-2" />}>
                <Chrome />
              </Suspense>
            </div>
          </nav>
        </header>
        <OfflineBanner />
        <main className="flex-1">{children}</main>
        {/* Reads the URL (usePathname): must be inside Suspense with Cache Components. */}
        <Suspense fallback={null}>
          <ServiceWorker />
        </Suspense>
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="max-w-xl">
              All passages are original and written for practice. IELTS is a registered trademark of its owners; this app is
              not affiliated with them.
            </p>
            <Link href="/review" className="hover:text-ink">
              Content review
            </Link>
          </div>
        </footer>
      </body>
    </html>
  );
}

/** Navigation, due-word count and account menu for the signed-in user (read at request time), or a sign-in link. */
async function Chrome() {
  await connection();
  const user = await currentUser();
  if (!user)
    return (
      <>
        <Link href="/login" className="flex h-10 items-center rounded-lg px-3 text-sm font-medium text-ink hover:bg-surface-2">
          Sign in
        </Link>
        <Link href="/signup" className="hidden h-10 items-center rounded-xl bg-accent px-4 text-sm font-medium text-surface hover:bg-accent-strong sm:flex">
          Create account
        </Link>
      </>
    );
  // Teachers have no word deck (they do not study in the app).
  const due = user.role === "teacher" ? 0 : await dueCount(getDb(), user.id);
  return (
    <>
      <MainNav role={user.role} due={due} />
      <UserMenu name={user.name} role={user.role} />
      <TabBar role={user.role} due={due} />
    </>
  );
}
