# IELTS Reading Trainer

An AI-powered coach for the IELTS Academic Reading test, built for two audiences:

- **Learners** get a coach that finds their weakest skill from their own answers, teaches it through their own mistakes, and shows with measured numbers whether they are actually improving.
- **Teachers** get a live classroom: they start a reading for the whole class and watch, in real time, which question each student is on, who left the app to open an AI assistant or the answer key, and where the class is struggling.

**Live demo:** https://ielts-reading-three.vercel.app (sign up as a student or a teacher; it's free). The first page has a question you can answer without an account.

![IELTS Reading Trainer home page](docs/screenshots/01-landing.png)

## The problem

IELTS Reading is where many candidates get stuck, and most practice tools are just a pile of past papers and an answer key. Learners practise a lot but rarely learn *why* they keep losing marks: confusing NOT GIVEN with FALSE, missing paraphrases, running out of time. Teachers have a second problem, and it got worse with AI. During an in-class reading, students can open an AI assistant or the answer key on their phone in seconds, and students hide their mistakes, so the teacher can't see each student's real weaknesses. A paper reading tells the teacher a score at the end; it doesn't tell them who struggled, where, or who didn't really read.

## What it does

### For teachers: a live classroom

1. **Create a class**: students join with a 6-character code from their own phones.
2. **Start a reading for the whole class**: pick a passage by band; it appears on every student's home screen, with a time limit.
3. **Watch it live**: for each student, the question they're on, how long they've been on it, and how many they've answered, refreshed every few seconds.
4. **See who leaves the app**: if a student switches to another app or tab (for example to ask an AI assistant), the teacher sees "Left the app" immediately, with how many times and for how long, plus an activity feed ("Sam left the app at Q3"). A focus loss, such as an assistant overlay, is shown separately as a hint, never as proof.
5. **Understand the class afterwards**: a students × question-types heatmap, "who needs what" groups by weakest skill, the hardest questions with who got them wrong, and a per-student report with their error log and their own explanations of mistakes.
6. **Between classes**: set homework with a due date, see each student's week and who needs attention, and use your own material, either read into text by AI or kept as the original PDF or photo.

If a teacher ends a reading early, the answers students already have are submitted for them, and late answers are not accepted.

Answers never reach students' browsers before they submit, and the AI tutor stays closed during a class reading until the student submits.

<table>
<tr>
<td width="72%"><img src="docs/screenshots/04-live.png" alt="Teacher's live view: each student's progress, and Olivia marked 'Left the app'"></td>
<td><img src="docs/screenshots/08-phone-reading.png" alt="A student's phone during a class reading"></td>
</tr>
<tr>
<td colspan="2"><img src="docs/screenshots/02-class.png" alt="Class page: the week per student and a students by question-type mastery heatmap"></td>
</tr>
</table>

### For learners

- **Daily coached session**: one button. The coach diagnoses one target from your skill map and error log, shows a worked example built from *your own* mistake, gives targeted practice just above your level (aiming for 70–85% success), then a timed passage, then an honest before/after summary. If nothing improved, it says so and changes the plan.
- **Adaptive placement test** (IRT / computerised adaptive testing) → CEFR level and estimated band.
- **Skill map** per question type and sub-skill (skimming, scanning, paraphrase recognition, inference), with mastery-based progression.
- **Evidence-based feedback**: after you answer, the supporting sentence is highlighted and the error type is explained. A T/F/NG trainer asks you to justify "Not Given".
- **AI tutor**: Socratic hints before you answer (it will not give the answer away), full explanations after.
- **Vocabulary section test**: many university English exams have a separate vocabulary part. 15 questions in 15 minutes: word formation, gap fill, phrasal verbs and collocations at B2 to C1, with a short explanation for every answer. Single-word levels come from published CEFR word lists.
- **Words from your reading**: tap any word while reading for a definition and its sentence in context; spaced repetition (FSRS); paraphrase-hunting drills.
- **Speed and exam practice**: words-per-minute tracking, skimming/scanning drills, a time coach, and a full 60-minute mock test in the real format.
- **Upload your own passage**: photograph a page from a book or a handout; a vision model reads it, you check the text, and it becomes a study passage (private to you).
- Installable PWA that works on phones. Answers you haven't sent yet survive a page reload.

| Today: one focus | Coached session | Progress, measured |
|---|---|---|
| ![Today page](docs/screenshots/05-today.png) | ![Coached session: learning from a real mistake, with the evidence marked in the text](docs/screenshots/06-session.png) | ![Progress page with weekly checkpoints](docs/screenshots/07-progress.png) |

![Vocabulary section test: phrasal verbs, with the chosen words marked in the sentence](docs/screenshots/09-vocabulary.png)

Every method is chosen from learning-science research (retrieval practice, spacing, interleaving, worked examples, self-explanation, deliberate practice) and low-utility methods like passive rereading are avoided on purpose.

## How AI is used

| Where | What the model does | Model (via [OpenRouter](https://openrouter.ai)) |
|---|---|---|
| Content pipeline | Writes original passages and questions in the official IELTS format. A **different** model then answers them blind; a passage is approved automatically only when both agree on every answer, and anything else goes to human review or is rejected. | Claude Sonnet 5.5 writes, Gemini Flash verifies |
| AI tutor | Socratic hints before answering; explanations after. | Claude Haiku 5.5 |
| Own-material upload | Reads text (and optionally questions) from a photo or PDF. | Claude Sonnet 5.5 (vision) |

Model IDs come from environment variables, so they can be swapped without code changes.

**Responsible use**
- **Answers never reach the browser before you submit.** Grading happens on the server; unit and end-to-end tests check for leaks.
- **The tutor can't give the answer away early.** Before you answer, it isn't given the answer, and any reply that states it or quotes the evidence sentence is replaced with a safe hint.
- **Original content only.** No Cambridge IELTS material. Every generated passage is checked against a content contract and the official format rules, then verified blind by a second model.
- **Honest progress.** The coach reports measured change from stored answers only, including no change or a drop. Rewards are for improvement, not streaks.
- **Costs are visible and capped.** Every model call logs its cost; the tutor and uploads have daily limits. The coach itself makes no model calls.
- **Uploaded text stays private** to the uploader (and the classes a teacher assigns it to). It never enters the shared bank.

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Drizzle ORM + libSQL (SQLite locally, [Turso](https://turso.tech) in production) · Better Auth · ts-fsrs · Zod · Recharts · Vitest + Playwright · deployed on Vercel

## Run it locally

Requirements: Node.js 24 or newer, and an [OpenRouter](https://openrouter.ai) API key for the AI features (the rest works without one).

```bash
git clone https://github.com/ulvwork-startup/ielts-reading.git
cd ielts-reading
npm install --force        # --force: Better Auth lists optional peers that npm reports as a conflict
cp .env.example .env.local # then add OPENROUTER_API_KEY
npm run db:setup           # creates data/local.db with the passage bank
npm run dev                # http://localhost:3000
```

Optional demo data (a learner with two weeks of history and a teacher with a class):

```bash
npm run demo:seed          # writes data/demo.db
npm run build
DATABASE_URL=file:data/demo.db npx next start -p 3300
```

Demo accounts for that local database are listed in [`docs/DEMO.md`](docs/DEMO.md).

**Checks:** `npm run lint`, `npm run typecheck`, `npm test` (unit), `npm run test:e2e` (Playwright).

**Deploying:** set `DATABASE_URL` and `DATABASE_AUTH_TOKEN` (Turso), `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `AUTH_ALLOWED_HOSTS`, `OPENROUTER_API_KEY` and the `OPENROUTER_MODEL_*` variables (see `.env.example`), then run `npm run db:setup` once against the hosted database.

## Project docs

- [`docs/FEATURES.md`](docs/FEATURES.md): the approved features with their research basis
- [`docs/ROADMAP.md`](docs/ROADMAP.md): build phases
- [`docs/IELTS-SPEC.md`](docs/IELTS-SPEC.md): official IELTS Reading format rules the content follows
- [`docs/PRINCIPLES.md`](docs/PRINCIPLES.md): which study methods are used and which are avoided

## Credits and licences

- Word lists: **New General Service List (NGSL) 1.2** and **New Academic Word List (NAWL) 1.2** by Browne, Culligan and Phillips, CC BY-SA 4.0. See [`src/content/wordlists/ATTRIBUTION.md`](src/content/wordlists/ATTRIBUTION.md).
- Dictionary: **Open English WordNet**, CC BY 4.0, with the Princeton WordNet licence. See [`src/content/dictionary/ATTRIBUTION.md`](src/content/dictionary/ATTRIBUTION.md).
- IELTS is a registered trademark of the University of Cambridge, the British Council and IDP Education. This project is not affiliated with or endorsed by them.
