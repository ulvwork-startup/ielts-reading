# Level path (feature 3)

- `levels.ts`, `src/db/progress.ts`: `recordAttempt` calls `refreshLevel` after every attempt and returns `levelChange`. Only answers after `users.levelStartAnswerId` (set by `setLevel`) count, and a level advances one step at a time, so every level is mastered on the path. Levels only move up automatically; a placement retake re-places the learner.
- Bank only: `levelHistory`, `recommendPassages` and the skill map read only `approved` passages (`inBank`, `bankBand` in `src/db/bank.ts`); `recordAttempt` skips mastery for private uploaded passages.
