# Placement test (feature 1)

- Placement (`/placement`, this folder, `src/db/placement.ts`): Rasch model on a band-anchored scale (theta = band − 6). Item b = `questions.difficulty` if calibrated, else `priorDifficulty(passage band, type, skill)`. One step = one question group; the server keeps state in `placement_tests` (current group + steps with their observations) and only ever sends the current public group. Answers are stored as attempts with mode `placement` (they feed mastery and the error log). Finishing sets `users.level` via `startingLevel`.
- Recalibrate item difficulties from stored answers: `npm run irt:calibrate`.
- The level path that starts from here: `src/lib/progress/CLAUDE.md`.
- `bankItems` and `calibrateBank` read only `approved` passages (`inBank`); uploaded private passages never get an IRT difficulty.
