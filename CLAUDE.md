# IELTS Reading

@AGENTS.md

## Project
- Learning and practice platform + app focused only on the IELTS Reading section.
- Learners can start at any level. The app places them by level and trains them step by step, adapting as they improve.
- It keeps going until the learner reaches the top level (Band 9).
- Methods must be grounded in learning-science research (what is proven most effective).
- Workflow: Claude proposes features; only features the user approves get recorded here.

## Roadmap
Phased plan with status and done criteria: `docs/ROADMAP.md`. Work one phase at a time; a phase closes only after the user tries it and approves. Update the status marks there when a phase starts or ends.

## Approved features
1–24 approved 2026-11-29; 25 approved 2026-12-01. Research basis in parentheses.

**A. Placement & personalization**
1. Adaptive placement test (IRT/CAT), ~15 min → CEFR level + estimated band.
2. Skill map: separate score per question type and sub-skill (skimming, scanning, paraphrase recognition, inference); route learner to weakest area.
3. Mastery-based progression: ~80–85% mastery required to unlock next level (Bloom 1984).
4. Text difficulty by lexical coverage: learner knows 95–98% of words in a text (Hu & Nation 2000; Laufer & Ravenhorst-Kalovski 2010).

**B. Vocabulary**
5. Academic vocabulary system: AWL (Coxhead 2000) + frequency lists, spaced repetition (FSRS), always in context (Cepeda et al. 2006).
6. Tap-a-word while reading: definition + example, one tap adds it to the review deck.
7. Paraphrase hunter: gamified drills matching question wording to text wording.

**C. Question types**
8. One lesson per IELTS question type (11+): worked example → guided → independent (worked-example/fading effect).
9. T/F/NG and Y/N/NG trainer: learner must justify "Not Given".
10. Interleaved practice: mixed question types after basics are learned (Rohrer & Taylor 2007).

**D. Feedback & metacognition**
11. Evidence-based feedback: highlight the supporting sentence, show the paraphrase match, explain the error type (Shute 2008).
12. Confidence rating per answer + calibration report.
13. Automatic error log, classified (vocabulary, paraphrase, attention, time); similar items resurface with spacing.
14. Self-explanation prompt after wrong answers (Chi et al. 1994).

**E. Speed & time**
15. Reading speed (WPM) tracking; timed repeated reading; skimming/scanning drills (Samuels 1979).
16. Time coach: 20 min per passage target, per-question time analysis.

**F. Exam simulation**
17. Full mock test in real format: 60 min, 3 passages, 40 questions, computer-delivered tools (highlight, notes), band estimate.
18. Separate Academic and General Training tracks (different text types and band tables).

**G. Extensive reading**
19. Leveled pleasure-reading library by interest (Jeon & Day 2016).

**H. AI**
20. AI tutor: Socratic hints, explains "why", never just gives the answer.
21. AI-generated passages + questions with quality control. Content must be original: Cambridge IELTS materials are copyrighted.

**I. Motivation & planning**
22. Personal study plan from target band + exam date; short daily distributed sessions (Dunlosky et al. 2013).
23. Progress dashboard: band trend, skill radar, moderate streaks/badges.
24. Design principle: no low-utility methods (passive rereading, highlighting alone); prefer retrieval practice and spacing (Dunlosky et al. 2013).

**J. Coaching**
25. Daily coached session ("Start today's session", one button on the home page): diagnose one target from the skill map + error log → short worked example built from the learner's own mistake → targeted practice just above level (aim for 70–85% success; deliberate practice, Ericsson 1993; desirable difficulties, Bjork 1994) with self-explanation before tutor help → transfer to a timed full passage → honest summary of measured change in the target skill. Weekly timed checkpoint; the plan changes if there is no gain. Reward measured improvement, not attendance. Navigation simplified to Today / Practice / Progress / Words, with the rest under "More" (nothing removed).

## Open questions
- Hosting, database and auth providers: decide later (local SQLite during development).

## Commands
- First-time / reset DB: `npm run db:setup` (migrate + seed into `data/local.db`)
- After changing `src/db/schema.ts`: `npm run db:generate` then `npm run db:migrate`
- Dev server: `npm run dev` (http://localhost:3000)
- Generate content (costs OpenRouter credit): `npm run content:generate -- --trial` (2 passages) | `-- --limit N` | `-- --only <spec-id>` | no flag = rest of the 60-passage plan (resumable). Summary: `npm run content:report`. Log: `data/generation-log.jsonl`.
- After generating or reviewing: `npm run content:export` writes the bank to `src/content/bank/*.json` (commit it; `db:seed` restores it, `db:seed -- --no-bank` skips it). `npm run content:reprofile` recomputes vocabulary profiles.
- Rebuild word lists from the official CSVs: `npx tsx scripts/build-wordlists.ts <folder>`
- Lint / types: `npm run lint`, `npm run typecheck`
- Unit tests: `npm test` (one file: `npx vitest run path/to/file.test.ts`)
- E2E tests: `npm run test:e2e` (recreates `data/e2e.db` with seed + bank each run, builds, serves on :3100, uses the Windows Edge browser; `PW_CHANNEL=chromium` to use Playwright's Chromium)
- Check OpenRouter key + models: `node --env-file=.env.local scripts/check-openrouter.mjs`
- Rebuild the dictionary from the Open English WordNet JSON release: `npx tsx scripts/build-dictionary.ts <unzipped folder>` (after the bank changes, so new passage words are covered)
- Recalibrate IRT item difficulties from stored answers: `npm run irt:calibrate` (`-- --min N` answers per item, default 3)
- Hackathon demo learner: `npm run demo:seed` (recreates `data/demo.db`: two weeks of history, backdated), then `npm run build` and the `web-demo` launch config (port 3300). Flow: `docs/DEMO.md`. Browser checks without touching `local.db`: copy a DB to `data/preview.db` and use `web-dev-preview-db` (next dev on :3000; stop any other `next dev` first).
<!-- Exact commands for: install, dev server, build, test (including a single test file), lint -->

## Conventions
- Content contract: `src/lib/content/schema.ts` (Zod, 14 question types) + `validate.ts` (cross-checks: evidence quotes exist verbatim, numbering 1..N, answers valid, word limits). Every passage goes through `upsertPassage()`, which runs both; never insert content rows directly.
- Gaps in templates are written `{{n}}` (n = question number). Multi-select MC items take several numbers (`itemMarks`).
- Seed passages (`src/content/seed/`) are original, hand-checked, and together must keep covering all 14 types (a test enforces it).
- Answers live in `questions.answer`, separate from prompt `data`. Never send answers to the client before the learner submits: pages pass `toPublicPassage()` output only; grading happens in the server action (`src/app/passages/[slug]/actions.ts` → `recordAttempt`). Unit + e2e tests check for leaks.
- Scoring lives only in `src/lib/practice/grading.ts` (pure, unit-tested). Over-limit typed answers are wrong; "choose TWO" MC gives one mark per correct letter, zero if too many letters.
- Highlights/notes are per-browser (localStorage `ielts:highlights:<slug>`); attempts, answers, error log and mastery are in the DB for the single `local` user.
- Server components that read the DB: wrap in `<Suspense>` and call `await connection()` first (Next 16 Cache Components would otherwise prerender DB data at build time).
- Content pipeline (`src/lib/generation/`): generator (`OPENROUTER_MODEL_CONTENT`) writes JSON → `checkCandidate` (Zod + `validatePassage` + group plan) with up to 2 repair rounds → a different model (`OPENROUTER_MODEL_VERIFY`, default `google/gemini-3.8-flash`) answers blind from `toPublicPassage` → `decideStatus`: full agreement + vocabulary within ±1.5 band = approved; ≤3 disagreements and ≤20% of marks = needs_review; more = rejected. Only `approved` passages reach learners (`listPassages`/`getPassageBySlug` default).
- Bank plan: `src/lib/generation/plan.ts` (10 bands × 6 topics, spec id = slug). Generator prompt forbids invented statistics/studies/people; spot-check facts when reviewing.
- `/review` (approve/reject) has no auth yet: gate it behind an admin role when auth lands.
- OpenRouter is called with plain `fetch` (`src/lib/generation/openrouter.ts`); `usage.cost` comes back on every response.
- Lexical profile (`src/lib/content/lexical.ts`) is computed in `upsertPassage`. `estimateDifficulty` is a vocabulary-only sanity check (frequency lists miss concrete everyday words); the passage's `difficulty` is the target band.
- Lessons (`/lessons`, `src/lib/lessons/`, `src/db/lessons.ts`): one per question type; stages example → guided → independent → passed (`advance`, forward only; pass = ≥80% in independent). Material comes from bank groups via `pickLessonGroups` (easiest = worked example, others rotate by attempts). Guided checks one item at a time (`checkItemAction`, appends to one attempt) with 2-level hints; independent/mixed submit one group (`recordAttempt` with `numbers`). All lesson answers update mastery and the error log like normal practice.
- NOT GIVEN trainer: in lessons, a NOT_GIVEN answer on T/F/NG or Y/N/NG needs a ≥10-char justification (checked client- and server-side), stored as the answer's self-explanation; `judgementFeedback` explains the specific confusion.
- Mixed practice (`/practice/mixed`) unlocks when the 6 `CORE_LESSONS` are passed; `planMixedRounds` never repeats a type in consecutive rounds and favours low-mastery types.
- Lesson server actions must not call `revalidatePath`: it re-renders the open lesson and swaps its questions mid-session.
- Placement (`/placement`, `src/lib/placement/`, `src/db/placement.ts`): Rasch model on a band-anchored scale (theta = band − 6). Item b = `questions.difficulty` if calibrated, else `priorDifficulty(passage band, type, skill)`. One step = one question group; the server keeps state in `placement_tests` (current group + steps with their observations) and only ever sends the current public group. Answers are stored as attempts with mode `placement` (they feed mastery and the error log). Finishing sets `users.level` via `startingLevel`.
- Level path (`src/lib/progress/levels.ts`, `src/db/progress.ts`): `recordAttempt` calls `refreshLevel` after every attempt and returns `levelChange`. Only answers after `users.levelStartAnswerId` (set by `setLevel`) count, and a level advances one step at a time, so every level is mastered on the path. Levels only move up automatically; a placement retake re-places the learner.
- Preview against a copy of the DB when another `next dev` already runs here: `npm run build`, then the `web-build-preview-db` launch config (`next start -p 3200`, `DATABASE_URL=file:data/preview.db`).
- Vocabulary (`src/lib/vocab/`, `src/db/vocab.ts`, `/words`): `lookupWord` (`dictionary.ts`) imports the 2 MB `oewn.json`, so only server code may import it; client components use `grades.ts`, `words.ts` and `dictionary-types.ts`. Tap-a-word sends slug + paragraph + offset; the server cuts the word and sentence from the stored passage. Cards are unique per lemma and keep the first sentence. The review prompt never contains the definition: it comes from `revealCardAction`. FSRS state is the ts-fsrs card JSON (`srs.ts` revives dates).
- Paraphrase hunter (`src/lib/vocab/paraphrase.ts`, `src/db/paraphrase.ts`): drills are rebuilt from question id + seed on every check, so nothing is stored and the right index never reaches the browser. Items without evidence or whose wording overlaps the evidence by more than `MAX_SHARED` are skipped. Each check updates `skill:paraphrase` mastery.
- Speed (`src/lib/speed/`, `src/db/speed.ts`, `/practice/speed`): a WPM reading counts only with ≥70% on 3–4 recall questions and at most `MAX_READING_WPM` (800) (`comprehensionNumbers`, rebuilt from the seed on the server). Skim drills come from matching-headings items, scan drills from items whose evidence is in one paragraph; both are rebuilt from question id (+ seed) to check, and update `skill:skimming` / `skill:scanning`. `src/db/items.ts` has `itemFor` and `bumpSkill` for such drills.
- Time coach (`src/lib/practice/timing.ts`): 20 min per passage, ~90 s per question; uses the per-question `timeMs` the practice screen already records.
- Mock test (`src/lib/mock/`, `src/db/mock.ts`, `/mock`): passages picked so marks sum to exactly 40 with rising bands; `offsetGroup` renumbers public groups (item numbers and `{{n}}` gaps) to 1–40 and `splitResponses` maps answers back. The server stores the deadline and autosaved answers; `getMock`/`activeMock` submit an expired test with the saved answers. Each passage is graded through `recordAttempt` (mode `mock`). Band is `estimatedBand` (Academic table) and must always be labelled as an estimate.
- `QuestionGroupPractice` hides the confidence rating when `onConfidence` is omitted (mock test, comprehension checks).
- AI tutor (`src/lib/tutor/`, `src/db/tutor.ts`, `TutorPanel` via `QuestionGroupPractice` `tutorSlug`): before the learner has an answer row for the question, the model is not given the answer and `leaksAnswer` replaces replies that state it or quote ≥6 evidence words with `safeHint`. `TUTOR_DAILY_LIMIT` per local day. Every reply stores model, tokens and `usage.cost` in `tutor_messages`. `TUTOR_MOCK=1` (set for e2e in `playwright.config.ts`) uses the free `createMockTutor`. Real smoke test: `DATABASE_URL=file:data/preview.db node --env-file=.env.local --import tsx scripts/tutor-smoke.ts` (~$0.001). Servers started by the Browser preview tool have no outbound network: real tutor calls fail there ("fetch failed").
- Study plan and dashboard (`src/lib/plan/plan.ts`, `src/db/dashboard.ts`, `/plan`, `/progress`): plans are rebuilt daily from saved settings; streaks never punish (yesterday still counts until today's session).
- Mistakes resurface: `recordAttempt` clears `errorLogs.nextReviewAt` for a question answered correctly; `/mistakes` lists due ones under "Ready to retry".
- PWA: `src/app/manifest.ts`, icons from `node scripts/make-icons.mjs`, hand-written `public/sw.js` (no Serwist plugin) registered by `ServiceWorker` in production only. Bump `VERSION` in `sw.js` when its caching rules change. Only GET pages under `/passages/` and `/library/` are saved; Server Actions are never cached.
- Principles check for low-utility methods: `docs/PRINCIPLES.md` (re-read before adding a study activity).
- DB code under `src/db/` uses relative imports (scripts run via tsx without the `@/` alias).
- Coach (feature 25; `src/lib/coach/coach.ts` pure + tested, `src/db/coach.ts`, `/today`, `CoachSession`): `coach_sessions` keeps the whole state (target, rounds with checked results, timed passage, review list, stored summary); actions in `src/app/today/actions.ts` return a fresh `SessionView` and never call `revalidatePath`. `startTodayAction` (home button, `/today`) redirects to `/placement` when there is no level and resumes an open session (abandoned after 18 h). Stages: daily diagnose → teach → practice → transfer → review → summary; checkpoint diagnose → checkpoint → summary.
- Coach rules: target = highest recency-weighted error rate among types with ≥3 recent answers (≥3 bank groups), else the least-practised type; a target cleared at ≥85% rests one session. Teach = the learner's latest wrong answer on the type (else the lesson's easiest group as worked example); never reuse its passage in practice. Practice = `PRACTICE_ROUNDS` groups, first at level + 0.5 (or where the last session on the same target left off), then `nextBand` (>85% up, <70% down); groups are chosen by band distance first. Transfer/checkpoint passages: nearest to the level, a re-read counts as 0.75 band further. After a wrong practice answer the explanation (`onReflected`, ≥10 chars) comes before the tutor and before the next set.
- Weekly checkpoint: due after `FIRST_CHECKPOINT_AFTER` (2) daily sessions, then every 7 days; one full passage at level, 20 min, auto-submitted by `PracticeSession` (`coach.timeLimitMs`), tutor only after submitting. No gain vs the previous checkpoint (`checkpointTrend`) changes the next daily session once: avoid the last two targets, prefer the type that lost most marks in the checkpoint, start one step easier, and say so.
- Coach summaries use stored answers only (`summarizeSession`): never invent reasons for a drop. Progress badges are earned by measured improvement only (no attendance badges or "days in a row").
- Navigation: Today / Practice (hub at `/practice`) / Progress / Words, the rest under `NavMore`. Pages are never removed, only moved.
<!-- Code style, naming, and file organization rules that cannot be inferred from the code -->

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
- Tech stack (approved 2026-11-29): Next.js 16 (App Router, `src/`) + React 19 + TypeScript + Tailwind CSS 4; Serwist (PWA); Drizzle ORM + libSQL/SQLite (local file in dev; Postgres or Turso later, needs a schema dialect change); ts-fsrs (spaced repetition); Zod (validate AI output); `openai` SDK pointed at OpenRouter base URL; Recharts; Vitest (unit) + Playwright (e2e). Auth and hosting deferred.
- Word frequency lists (approved 2026-11-29): NGSL (general) + NAWL (academic) for lexical-coverage difficulty (feature 4). Verify license and add attribution before shipping the data. Not AWL (unclear commercial terms).
- Dictionary source (approved 2026-11-30): Open English WordNet (CC BY 4.0; keep the Princeton WordNet notice too) for definitions in tap-a-word and vocabulary review (features 5, 6). Filter it to words in the bank + NGSL + NAWL and ship a small JSON with an ATTRIBUTION note. The main example is always the passage sentence the word came from; WordNet examples are extra. Not Wiktionary (CC BY-SA, 2.9 GB raw, noisy) and no AI-generated definitions for now.
- Module order: Academic first. General Training added later as a separate track (its section 3 overlaps Academic skills).
- Project lives in `C:\dev\ielts_reading` (moved out of OneDrive: syncing node_modules breaks installs).

## Gotchas
- Next.js 16 differs from older versions: read `node_modules/next/dist/docs/` before writing Next.js code (see AGENTS.md).
- `@types/node` must stay at ^26 (runtime is Node 26); the template's ^20 conflicts with vitest.
- npm 11 skips unapproved install scripts (esbuild postinstall). esbuild works without it; don't approve scripts unless something breaks.
- Internet here is slow (~1 Mbit/s) and npm sometimes gets ECONNRESET: retry with `--fetch-retries=5`.
<!-- Misleading areas, things that broke before, corrections given more than once -->
