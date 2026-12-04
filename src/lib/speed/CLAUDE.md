# Speed drills (feature 15)

- Speed (this folder, `src/db/speed.ts`, `/practice/speed`): a WPM reading counts only with ≥70% on 3–4 recall questions and at most `MAX_READING_WPM` (800) (`comprehensionNumbers`, rebuilt from the seed on the server). Skim drills come from matching-headings items, scan drills from items whose evidence is in one paragraph; both are rebuilt from question id (+ seed) to check, and update `skill:skimming` / `skill:scanning`. `src/db/items.ts` has `itemFor` and `bumpSkill` for such drills.
