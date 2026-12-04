# Approved features

Only features the user approves are listed here (Claude proposes, the user decides). 1–24 approved 2026-11-29; 25 approved 2026-12-01; 26–29 approved 2026-12-04. Research basis in parentheses. Phases and status: `docs/ROADMAP.md`.

**A. Placement & personalization**
1. Adaptive placement test (IRT/CAT), ~15 min → CEFR level + estimated band.
2. Skill map: separate score per question type and sub-skill (skimming, scanning, paraphrase recognition, inference); route learner to weakest area.
3. Mastery-based progression: ~80–85% mastery required to unlock next level (Bloom 1984).
4. Text difficulty by lexical coverage: learner knows 95–98% of words in a text (Hu & Nation 2000; Laufer & Ravenhorst-Kalovski 2010).

**B. Vocabulary**
5. Academic vocabulary system: AWL (Coxhead 2000) + frequency lists, spaced repetition (FSRS), always in context (Cepeda et al. 2006).
6. Tap-a-word while reading: definition + example, one tap adds it to the review deck.
7. Paraphrase hunter: gamified drills matching question wording to text wording.

**C. Question types**
8. One lesson per IELTS question type (11+): worked example → guided → independent (worked-example/fading effect).
9. T/F/NG and Y/N/NG trainer: learner must justify "Not Given".
10. Interleaved practice: mixed question types after basics are learned (Rohrer & Taylor 2007).

**D. Feedback & metacognition**
11. Evidence-based feedback: highlight the supporting sentence, show the paraphrase match, explain the error type (Shute 2008).
12. Confidence rating per answer + calibration report.
13. Automatic error log, classified (vocabulary, paraphrase, attention, time); similar items resurface with spacing.
14. Self-explanation prompt after wrong answers (Chi et al. 1994).

**E. Speed & time**
15. Reading speed (WPM) tracking; timed repeated reading; skimming/scanning drills (Samuels 1979).
16. Time coach: 20 min per passage target, per-question time analysis.

**F. Exam simulation**
17. Full mock test in real format: 60 min, 3 passages, 40 questions, computer-delivered tools (highlight, notes), band estimate.
18. Separate Academic and General Training tracks (different text types and band tables).

**G. Extensive reading**
19. Leveled pleasure-reading library by interest (Jeon & Day 2016).

**H. AI**
20. AI tutor: Socratic hints, explains "why", never just gives the answer.
21. AI-generated passages + questions with quality control. Content must be original: Cambridge IELTS materials are copyrighted.

**I. Motivation & planning**
22. Personal study plan from target band + exam date; short daily distributed sessions (Dunlosky et al. 2013).
23. Progress dashboard: band trend, skill radar, moderate streaks/badges.
24. Design principle: no low-utility methods (passive rereading, highlighting alone); prefer retrieval practice and spacing (Dunlosky et al. 2013).

**J. Coaching**
25. Daily coached session ("Start today's session", one button on the home page): diagnose one target from the skill map + error log → short worked example built from the learner's own mistake → targeted practice just above level (aim for 70–85% success; deliberate practice, Ericsson 1993; desirable difficulties, Bjork 1994) with self-explanation before tutor help → transfer to a timed full passage → honest summary of measured change in the target skill. Weekly timed checkpoint; the plan changes if there is no gain. Reward measured improvement, not attendance. Navigation simplified to Today / Practice / Progress / Words, with the rest under "More" (nothing removed).

**K. Teacher & classroom**
26. Teacher accounts and classes: a teacher opens an account, creates a class, students join it, and the teacher assigns a reading to do in class.
27. Teacher analytics: the teacher sees, per student and for the whole class, the statistics the app already computes (where each student gets stuck, question-type mastery, strong and weak skills, error log).
28. Live in-class monitoring: while an assigned reading runs, the teacher sees each student's in-app state live (current question, progress, time on the question). Only activity inside the app; no screen streaming.
29. Leaving-the-app detection: during an assigned reading, the teacher sees when and for how long a student left the app (tab switch, other app, screen off: reliable via page visibility) and focus losses such as an assistant overlay (partial: shown as a flag, never as proof). A real device lock is not possible on students' own phones from a web app; see the "Classroom integrity" decision in `CLAUDE.md`.
