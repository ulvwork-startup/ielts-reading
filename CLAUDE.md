# IELTS Reading

@AGENTS.md

## Project
- Learning and practice platform + app focused only on the IELTS Reading section.
- Learners can start at any level. The app places them by level and trains them step by step, adapting as they improve.
- It keeps going until the learner reaches the top level (Band 9).
- Methods must be grounded in learning-science research (what is proven most effective).
- Second audience (2026-12-04): teachers using the app in class. Problems it solves: students open AI or the answer key during a class reading, and teachers can't see each student's real weaknesses (students hide mistakes; a detailed picture per student is hard to build by hand). The self-study learner and the coach stay; the teacher layer sits on top.
- Workflow: Claude proposes features; only features the user approves get recorded in `docs/FEATURES.md`.

## Where things are written
- Approved features (1–36, numbered, with research basis): `docs/FEATURES.md`.
- Roadmap: `docs/ROADMAP.md`. Work one phase at a time; a phase closes only after the user tries it and approves. Update the status marks there when a phase starts or ends.
- Module notes: each `src/lib/<module>/CLAUDE.md` (auth, classroom, coach, content, generation, lessons, mock, placement, plan, practice, progress, speed, tutor, upload, vocab). They also cover that module's `src/db/` file and `src/app/` routes: read the module's note before changing any of them.
- Official IELTS Reading format rules, item-difficulty research and the bank audit: `docs/IELTS-SPEC.md` (read before changing generation prompts, validators or the mock).
- Principles check for low-utility methods: `docs/PRINCIPLES.md` (re-read before adding a study activity). Demo flow: `docs/DEMO.md`.
- Redesign brief (direction, reading typography, order, what must not break): `docs/DESIGN.md`. Read it before changing any UI.

## Open questions
- Is teacher mode the centre of the hackathon demo? Student age range (consent for minors)? Deferred by the user 2026-12-04.
- How reliably focus loss catches the power-button Gemini overlay: test on a real phone before promising it.

## Commands
- First-time / reset DB: `npm run db:setup` (migrate + seed into `data/local.db`)
- After changing `src/db/schema.ts`: `npm run db:generate` then `npm run db:migrate`
- Dev server: `npm run dev` (http://localhost:3000)
- Generate content (costs OpenRouter credit): `npm run content:generate -- --trial` (2 passages) | `-- --limit N` | `-- --only <spec-id>` | no flag = rest of the 60-passage plan (resumable). Summary: `npm run content:report`. Log: `data/generation-log.jsonl`.
- Check seed + bank against the content contract and official IELTS rules: `npm run content:audit` (`-- -v` lists each problem).
- After editing question wording/numbering in the seed or bank: `npm run content:sync` (dry run) then `-- --write` updates an existing DB in place and keeps learners' history; never `db:seed` over a DB with history (the cascade deletes its attempts).
- After generating or reviewing: `npm run content:export` writes the bank to `src/content/bank/*.json` (commit it; `db:seed` restores it, `db:seed -- --no-bank` skips it). `npm run content:reprofile` recomputes vocabulary profiles.
- Own material (feature 30): `OPENROUTER_MODEL_VISION` (reads photos/PDFs; tried `anthropic/claude-sonnet-5.5`), `UPLOAD_DAILY_LIMIT` (default 10), `UPLOAD_MOCK=1` (free stand-in models, set for e2e). Details: `src/lib/upload/CLAUDE.md`.
- Rebuild word lists from the official CSVs: `npx tsx scripts/build-wordlists.ts <folder>`
- Lint / types: `npm run lint`, `npm run typecheck`
- Unit tests: `npm test` (one file: `npx vitest run path/to/file.test.ts`)
- E2E tests: `npm run test:e2e` (recreates `data/e2e.db` with seed + bank each run, builds, serves on :3100, uses the Windows Edge browser; `PW_CHANNEL=chromium` to use Playwright's Chromium). `e2e/auth.setup.ts` signs up one learner first; specs run signed in as that learner unless they open their own contexts (`e2e/classroom.spec.ts`).
- Check OpenRouter key + models: `node --env-file=.env.local scripts/check-openrouter.mjs`
- Rebuild the dictionary from the Open English WordNet JSON release: `npx tsx scripts/build-dictionary.ts <unzipped folder>` (after the bank changes, so new passage words are covered)
- Forgotten password (no email reset yet): `npm run auth:set-password -- <email> <new password>` (uses `DATABASE_URL`, default `data/local.db`; signs the account out everywhere).
- Recalibrate IRT item difficulties from stored answers: `npm run irt:calibrate` (`-- --min N` answers per item, default 3)
- Design screenshots (needs the `web-demo` server on :3300): `npx tsx scripts/capture-screens.ts data/keep/design/<before|after>` (phone + desktop student, desktop teacher, sign-in; GET pages only).
- Hackathon demo: `npm run demo:seed` (recreates `data/demo.db`: learner with two weeks of history, backdated, plus a teacher with a class and one finished class reading; local demo accounts in `docs/DEMO.md`), then `npm run build` and the `web-demo` launch config (port 3300). Flow: `docs/DEMO.md`.
- Browser checks without touching `local.db`: copy a DB to `data/preview.db`, then either `web-dev-preview-db` (next dev on :3000; stop any other `next dev` first) or, when another `next dev` already runs here, `npm run build` + `web-build-preview-db` (`next start -p 3200`, `DATABASE_URL=file:data/preview.db`).

## Conventions (whole app)
- Private uploaded passages (feature 30) are the one exception to the next rule: `insertUploadedPassage`, no validation. Any new query over `passages` filters with `inBank` (`src/db/bank.ts`); any learner page that can meet a private passage loads it with `getReadablePassage`.
- Content goes in only through `upsertPassage()` (Zod contract + cross-checks, see `src/lib/content/CLAUDE.md`); never insert content rows directly. Only `approved` passages reach learners.
- Answers live in `questions.answer`, separate from prompt `data`. Never send answers to the client before the learner submits: pages pass `toPublicPassage()` output only; grading happens in the server action (`src/app/passages/[slug]/actions.ts` → `recordAttempt`). Unit + e2e tests check for leaks. Drills that need a right answer rebuild it on the server from question id + seed.
- Scoring lives only in `src/lib/practice/grading.ts`.
- Every graded answer goes through `recordAttempt`, which updates mastery, the error log and the level path. It clears `errorLogs.nextReviewAt` for a question answered correctly; `/mistakes` lists due ones under "Ready to retry".
- Accounts (Phase 10): every page and Server Action gets the user from `src/lib/auth/session.ts` (`requireStudentId` for learner pages, `requireTeacher`, `requireUserId` for shared ones, `currentUser`), never from the browser. Teachers never reach learner pages (see `src/lib/auth/CLAUDE.md`). Teacher-only data goes through the access checks in `src/db/classes.ts`. Highlights/notes are per-browser (localStorage `ielts:highlights:<slug>`); attempts, answers, error log and mastery are in the DB per user.
- Server components that read the DB: wrap in `<Suspense>` and call `await connection()` first (Next 16 Cache Components would otherwise prerender DB data at build time).
- Server actions behind a running session (lessons, coach) must not call `revalidatePath`: it re-renders the open screen and swaps its questions mid-session.
- DB code under `src/db/` uses relative imports (scripts run via tsx without the `@/` alias).
- Navigation: students Today / Practice (hub at `/practice`) / Progress / Words, the rest under `NavMore`; teachers Classes / Passages / My material. Pages are never removed, only moved.
- PWA: `src/app/manifest.ts`, icons from `node scripts/make-icons.mjs`, hand-written `public/sw.js` (no Serwist plugin) registered by `ServiceWorker` in production only. Bump `VERSION` in `sw.js` when its caching rules change. Only GET pages under `/passages/` and `/library/` are saved; Server Actions are never cached.

## Decisions
- Platform: web app first (installable PWA, works on phones). Native mobile maybe later.
- UI language: English only.
- Pricing: completely free until the app works end to end; monetization later.
- LLM provider: OpenRouter (not the direct Claude API). Model IDs come from env vars, never hard-coded, so models can be swapped.
- OpenRouter API key lives only in `.env.local` (git-ignored). Never commit or print it. `.env.example` lists the variable names.
- Models (approved 2026-11-29, verify with sample passages before bulk generation):
  - Content generation (passages + questions, generated once and stored): `anthropic/claude-sonnet-5.5` → `OPENROUTER_MODEL_CONTENT`
  - AI tutor / feedback (real-time, frequent): `anthropic/claude-haiku-5.5` → `OPENROUTER_MODEL_TUTOR`
  - Development/testing: `anthropic/claude-haiku-5.5` → `OPENROUTER_MODEL_DEV` (same as the tutor model, so tests match production; ~$0.10/$0.50 per 1M tokens). Switched from `google/gemma-4-31b-it:free` because free tier is 50 req/day and weaker at exact answer keys.
- Tech stack (approved 2026-11-29): Next.js 16 (App Router, `src/`) + React 19 + TypeScript + Tailwind CSS 4; Serwist (PWA); Drizzle ORM + libSQL/SQLite (local file in dev; Postgres or Turso later, needs a schema dialect change); ts-fsrs (spaced repetition); Zod (validate AI output); `openai` SDK pointed at OpenRouter base URL; Recharts; Vitest (unit) + Playwright (e2e).
- Accounts and hosting (approved 2026-12-04): Better Auth (Drizzle adapter, email + password; Google sign-in optional) with student / teacher roles. Development stays on the local SQLite file; Turso (hosted libSQL, same schema, no dialect change) and Vercel only when the app is finished: no deployment before then. Live classroom monitoring uses polling every 2–3 s (no WebSocket service).
- Word frequency lists (approved 2026-11-29): NGSL (general) + NAWL (academic) for lexical-coverage difficulty (feature 4). Verify license and add attribution before shipping the data. Not AWL (unclear commercial terms).
- Dictionary source (approved 2026-11-30): Open English WordNet (CC BY 4.0; keep the Princeton WordNet notice too) for definitions in tap-a-word and vocabulary review (features 5, 6). Filter it to words in the bank + NGSL + NAWL and ship a small JSON with an ATTRIBUTION note. The main example is always the passage sentence the word came from; WordNet examples are extra. Not Wiktionary (CC BY-SA, 2.9 GB raw, noisy) and no AI-generated definitions for now.
- Design direction (2026-12-05, revised 2026-12-06): "highlighter" language chosen by the user: white paper, ink-black type and buttons, fluorescent yellow (#e9f542) as the one loud colour, pink/cyan markers only for mistakes/words, ink-ruled sheets instead of boxed cards, Bricolage Grotesque + Newsreader self-hosted in `src/app/fonts/`. Light by default, night theme via prefers-color-scheme. Students on phones (mobile-first), teachers on computers. Details: `docs/DESIGN.md`.
- Module order: Academic first. General Training added later as a separate track (its section 3 overlaps Academic skills).
- Project lives in `C:\dev\ielts_reading` (moved out of OneDrive: syncing node_modules breaks installs).
- Classroom integrity (2026-12-04): students use their own phones, so a web app can't lock the device or block the power-button assistant. Detection + live monitoring (features 28, 29) is the main answer. A real lock needs a native app (Android lock task, which the student can exit on a personal phone; iOS Assessment Mode, which needs an Apple entitlement): later, not before the hackathon. The answer key is already safe: answers never reach the browser before submit.

## Gotchas
- Windows PowerShell here blocks scripts (execution policy), so `npm` (npm.ps1) fails in the user's terminal: use `npm.cmd` / `npx.cmd` there (e.g. `npm.cmd run dev`). The Bash tool is not affected.
- `better-auth` lists many optional peers (vue, svelte, prisma…) and npm 11 reports a bogus conflict: install with `--force`, never `--legacy-peer-deps` (that drops vitest's auto-installed `vite` peer).
- Env for accounts: `BETTER_AUTH_SECRET` (required outside development), `AUTH_ALLOWED_HOSTS` (extra hosts, e.g. a LAN IP for phones). Add both to `.env.example`.
- Next.js 16 differs from older versions: read `node_modules/next/dist/docs/` before writing Next.js code (see AGENTS.md).
- `@types/node` must stay at ^26 (runtime is Node 26); the template's ^20 conflicts with vitest.
- npm 11 skips unapproved install scripts (esbuild postinstall). esbuild works without it; don't approve scripts unless something breaks.
- Internet here is slow (~1 Mbit/s) and npm sometimes gets ECONNRESET: retry with `--fetch-retries=5`.
- Servers started by the Browser preview tool have no outbound network: real OpenRouter calls fail there ("fetch failed").
