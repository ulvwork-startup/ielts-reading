# AI tutor (feature 20)

- Tutor (this folder, `src/db/tutor.ts`, `TutorPanel` via `QuestionGroupPractice` `tutorSlug`): before the learner has an answer row for the question, the model is not given the answer and `leaksAnswer` replaces replies that state it or quote ≥6 evidence words with `safeHint`. `TUTOR_DAILY_LIMIT` per local day. Every reply stores model, tokens and `usage.cost` in `tutor_messages`.
- `TUTOR_MOCK=1` (set for e2e in `playwright.config.ts`) uses the free `createMockTutor`. Real smoke test: `DATABASE_URL=file:data/preview.db node --env-file=.env.local --import tsx scripts/tutor-smoke.ts` (~$0.001).
- Servers started by the Browser preview tool have no outbound network: real tutor calls fail there ("fetch failed").
- The tutor loads the passage with `getReadablePassage` (`src/db/uploads.ts`), so a private uploaded passage answers only its owner or a class it was assigned to.
