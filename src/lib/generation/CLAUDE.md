# Content pipeline (feature 21)

- Generator (`OPENROUTER_MODEL_CONTENT`) writes JSON → `checkCandidate` (Zod + `validatePassage` + group plan) with up to 2 repair rounds → a different model (`OPENROUTER_MODEL_VERIFY`, default `google/gemini-3.8-flash`) answers blind from `toPublicPassage` → `decideStatus`: full agreement + vocabulary within ±1.5 band = approved; ≤3 disagreements and ≤20% of marks = needs_review; more = rejected. Only `approved` passages reach learners (`listPassages`/`getPassageBySlug` default).
- The generator prompt states the official format rules (`docs/IELTS-SPEC.md`); `checkCandidate` enforces them through `validatePassage`, so a candidate that breaks text order or copies its evidence goes back for repair.
- Bank plan: `plan.ts` (10 bands × 6 topics, spec id = slug). Generator prompt forbids invented statistics/studies/people; spot-check facts when reviewing.
- `/review` (approve/reject) has no auth yet: gate it behind an admin role when auth lands.
- OpenRouter is called with plain `fetch` (`openrouter.ts`); `usage.cost` comes back on every response.
