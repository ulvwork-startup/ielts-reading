# IELTS Reading Trainer

An AI-powered coach for the IELTS Academic Reading test. It finds each learner's weakest skill from their own answers, teaches it through their own mistakes, and shows with measured numbers whether they are actually improving. Teachers get a classroom layer on top.

**Live demo:** https://ielts-reading-three.vercel.app (sign up as a student or a teacher; it's free)

## The problem

IELTS Reading is where many candidates get stuck, and most practice tools are just a pile of past papers and an answer key. Learners practise a lot but rarely learn *why* they keep losing marks: confusing NOT GIVEN with FALSE, missing paraphrases, running out of time. Teachers have a second problem. During an in-class reading, students can open an AI assistant or the answer key on their phone, and students hide their mistakes, so the teacher can't see each student's real weaknesses.

## What it does

**For learners**
- **Daily coached session**: one button. The coach diagnoses one target from your skill map and error log, shows a worked example built from *your own* mistake, gives targeted practice just above your level (aiming for 70–85% success), then a timed passage, then an honest before/after summary. If nothing improved, it says so and changes the plan.
- **Adaptive placement test** (IRT / computerised adaptive testing) → CEFR level and estimated band.
- **Skill map** per question type and sub-skill (skimming, scanning, paraphrase recognition, inference), with mastery-based progression.
- **Evidence-based feedback**: after you answer, the supporting sentence is highlighted and the error type is explained. A T/F/NG trainer asks you to justify "Not Given".
- **AI tutor**: Socratic hints before you answer (it will not give the answer away), full explanations after.
- **Vocabulary**: tap any word while reading for a definition and its sentence in context; spaced repetition (FSRS); paraphrase-hunting drills.
- **Speed and exam practice**: words-per-minute tracking, skimming/scanning drills, a time coach, and a full 60-minute mock test in the real format.
- **Upload your own passage**: photograph a page from a book or a handout; a vision model reads it, you check the text, and it becomes a study passage (private to you).
- Installable PWA that works on phones.

**For teachers**
- Classes that students join with a 6-character code; assign a reading to do in class.
- **Live monitoring** of an assigned reading: which question each student is on, time on it, progress.
- **Leaving-the-app detection**: when and for how long a student switched apps or tabs (shown as a signal, never as proof).
- **Class analytics**: a students × question-types heatmap, "who needs what" groups, hardest questions, and a per-student report with their error log.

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
