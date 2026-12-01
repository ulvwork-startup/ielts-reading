import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Source_Serif_4 } from "next/font/google";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DueBadge } from "@/components/vocab/due-badge";
import { OfflineBanner, ServiceWorker } from "@/components/pwa/service-worker";
import { getDb } from "@/db/client";
import { LOCAL_USER_ID } from "@/db/practice";
import { dueCount } from "@/db/vocab";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const readingSerif = Source_Serif_4({ variable: "--font-reading-serif", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "IELTS Reading Trainer", template: "%s · IELTS Reading Trainer" },
  description: "Step-by-step, research-based practice for the IELTS Reading test.",
  icons: { icon: "/favicon.ico", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "IELTS Reading", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#1f4e79" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${readingSerif.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <header className="border-b border-line bg-surface">
          <nav className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight text-ink">
              <span
                aria-hidden
                className="grid h-7 w-7 place-items-center rounded-md bg-accent text-sm font-bold text-surface"
              >
                R
              </span>
              IELTS Reading Trainer
            </Link>
            <div className="flex flex-wrap items-center gap-1 text-sm">
              <Link href="/path" className="rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink">
                My path
              </Link>
              <Link href="/plan" className="rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink">
                Plan
              </Link>
              <Link href="/progress" className="rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink">
                Progress
              </Link>
              <Link href="/skills" className="rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink">
                Skills
              </Link>
              <Link href="/words" className="flex items-center rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink">
                Words
                <Suspense fallback={null}>
                  <NavDue />
                </Suspense>
              </Link>
              <Link href="/lessons" className="rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink">
                Lessons
              </Link>
              <Link href="/practice/speed" className="rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink">
                Speed
              </Link>
              <Link href="/mock" className="rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink">
                Mock test
              </Link>
              <Link href="/passages" className="rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink">
                Passages
              </Link>
              <Link href="/library" className="rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink">
                Library
              </Link>
              <Link href="/mistakes" className="rounded-md px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink">
                My mistakes
              </Link>
            </div>
          </nav>
        </header>
        <OfflineBanner />
        <main className="flex-1">{children}</main>
        {/* Reads the URL (usePathname): must be inside Suspense with Cache Components. */}
        <Suspense fallback={null}>
          <ServiceWorker />
        </Suspense>
        <footer className="border-t border-line py-6 text-center text-xs text-muted">
          All passages are original and written for practice. IELTS is a registered trademark of its owners; this app
          is not affiliated with them. ·{" "}
          <Link href="/review" className="hover:text-ink">
            Content review
          </Link>
        </footer>
      </body>
    </html>
  );
}

/** Cards due now, read at request time (wrapped in Suspense in the nav). */
async function NavDue() {
  await connection();
  return <DueBadge initial={await dueCount(getDb(), LOCAL_USER_ID)} />;
}
