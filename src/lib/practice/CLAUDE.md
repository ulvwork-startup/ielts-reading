# Practice: grading and time coach (features 11–14, 16)

- Scoring lives only in `grading.ts` (pure, unit-tested). Over-limit typed answers are wrong (the limit counts what was typed); numbers may be typed as figures or words ("7" = "seven"); "choose TWO" MC gives one mark per correct letter, zero if too many letters.
- Time coach (`timing.ts`): 20 min per passage, ~90 s per question; uses the per-question `timeMs` the practice screen already records.
- `QuestionGroupPractice` hides the confidence rating when `onConfidence` is omitted (mock test, comprehension checks).
