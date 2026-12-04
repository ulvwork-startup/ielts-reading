# Lessons (features 8, 9, 10)

- Lessons (`/lessons`, this folder, `src/db/lessons.ts`): one per question type; stages example → guided → independent → passed (`advance`, forward only; pass = ≥80% in independent). Material comes from bank groups via `pickLessonGroups` (easiest = worked example, others rotate by attempts). Guided checks one item at a time (`checkItemAction`, appends to one attempt) with 2-level hints; independent/mixed submit one group (`recordAttempt` with `numbers`). All lesson answers update mastery and the error log like normal practice.
- NOT GIVEN trainer: in lessons, a NOT_GIVEN answer on T/F/NG or Y/N/NG needs a ≥10-char justification (checked client- and server-side), stored as the answer's self-explanation; `judgementFeedback` explains the specific confusion.
- Mixed practice (`/practice/mixed`) unlocks when the 6 `CORE_LESSONS` are passed; `planMixedRounds` never repeats a type in consecutive rounds and favours low-mastery types.
- Lesson server actions must not call `revalidatePath`: it re-renders the open lesson and swaps its questions mid-session.
