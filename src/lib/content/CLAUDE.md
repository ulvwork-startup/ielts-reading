# Content contract (feature 4, 21)

- Contract: `schema.ts` (Zod, 14 question types) + `validate.ts` (cross-checks: evidence quotes exist verbatim, numbering 1..N, answers valid, word limits). Every passage goes through `upsertPassage()`, which runs both; never insert content rows directly.
- Gaps in templates are written `{{n}}` (n = question number). Multi-select MC items take several numbers (`itemMarks`).
- Seed passages (`src/content/seed/`) are original, hand-checked, and together must keep covering all 14 types (a test enforces it).
- Lexical profile (`lexical.ts`) is computed in `upsertPassage`. `estimateDifficulty` is a vocabulary-only sanity check (frequency lists miss concrete everyday words); the passage's `difficulty` is the target band.
