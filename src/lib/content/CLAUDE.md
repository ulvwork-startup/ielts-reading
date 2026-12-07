# Content contract (feature 4, 21)

- Contract: `schema.ts` (Zod, 14 question types) + `validate.ts` (cross-checks: evidence quotes exist verbatim, numbering 1..N, answers valid, word limits) + `standards.ts` (official IELTS rules: text order, paraphrased stems by band, reuse wording; soft "one part of the text" warnings). Every passage goes through `upsertPassage()`, which runs all of them; never insert content rows directly. Rules and sources: `docs/IELTS-SPEC.md`. `npm run content:audit` checks seed + bank.
- Editing stored content: `upsertPassage` deletes and re-inserts, and the cascade deletes learners' attempts and answers for that passage. To change only question wording or numbering in a database that has history, use `updateQuestionsInPlace` (`npm run content:sync`), which keeps row ids; items are matched on answer + evidence, so those must not change.
- Gaps in templates are written `{{n}}` (n = question number). Multi-select MC items take several numbers (`itemMarks`).
- Seed passages (`src/content/seed/`) are original, hand-checked, and together must keep covering all 14 types (a test enforces it).
- Lexical profile (`lexical.ts`) is computed in `upsertPassage`. `estimateDifficulty` is a vocabulary-only sanity check (frequency lists miss concrete everyday words); the passage's `difficulty` is the target band.
