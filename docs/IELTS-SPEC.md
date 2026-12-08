# IELTS Academic Reading: format rules and difficulty (researched 2026-12-07)

The rules the content pipeline, validators, and mock test must follow (uploaded passages, feature 30, are exempt). Section 1–3 are the official format (paraphrased from ielts.org, not copied). Section 4 is research on what makes items hard. Section 5 is an audit of our bank against both. Section 6 lists the gaps.

Official Cambridge/IELTS passages and questions are copyrighted: we follow the format, never the content.

## 1. Test level (official)

- 60 minutes, 3 sections, 40 questions, 1 mark each, no negative marking. Raw score → band 1–9 in whole or half bands.
- Total text length 2,150–2,750 words across the 3 sections (so roughly 700–900 words per passage).
- Sources: books, journals, magazines, newspapers and online resources, written for a **non-specialist** audience; topics of general interest to undergraduate/postgraduate students.
- Styles vary: narrative, descriptive, discursive/argumentative. **At least one text contains detailed logical argument.**
- Texts may include diagrams, graphs or illustrations.
- Technical vocabulary gets a simple dictionary definition (a glossary) in the text.
- The number of questions per type is "variable" for every type.
- Not official but consistently reported by prep material: the three sections usually get harder from 1 to 3, and section 3 is often the argumentative one.

Band from raw score: ielts.org gives only averages, and says cut-offs vary slightly by test version: about **15/40 → 5, 23 → 6, 30 → 7, 35 → 8**. Third-party full tables disagree at the top; treat any table as an estimate (our mock already labels the band "estimated").

## 2. Question types (official, 11 types; we split some into 14)

| # | Official type | Our type(s) | Answers in text order? | Options / reuse | Skill it tests (official) |
|---|---|---|---|---|---|
| 1 | Multiple choice | `multiple_choice` | **Yes** | 1 of 4 (question or sentence beginning), or several from a longer list | detail or main points |
| 2 | Identifying information | `true_false_not_given` | not stated (prep material: yes) | TRUE / FALSE / NOT GIVEN | recognise specific information |
| 3 | Identifying writer's views/claims | `yes_no_not_given` | not stated (prep material: yes) | YES / NO / NOT GIVEN | recognise opinions or ideas |
| 4 | Matching information | `matching_information` | No | paragraphs; not all used; reuse only if the instructions say "You may choose any paragraph more than once" | scan for specific information: detail, example, reason, description, comparison, summary, explanation |
| 5 | Matching headings | `matching_headings` | No | always more headings than paragraphs; no heading used twice; some paragraphs may be left out; one may be given as an example | main idea vs supporting idea |
| 6 | Matching features | `matching_features` | No | some options unused; reuse only when the instructions say "You may use any option more than once" | relationships between facts; opinions and theories; skim + scan, then careful reading |
| 7 | Matching sentence endings | `matching_sentence_endings` | **Yes** (beginnings follow the text) | more endings than beginnings | main ideas |
| 8 | Sentence completion | `sentence_completion` | **Yes** | words from the text, word limit | detail / specific information |
| 9 | Summary / note / table / flow-chart completion | `summary_completion`, `note_completion`, `table_completion`, `flow_chart_completion` | **No**, but answers usually come from **one part** of the text; the summary is normally not of the whole text | either words from the text (word limit) or a list of words to choose from | details and/or main ideas of a part; word class of the gap |
| 10 | Diagram label completion | `diagram_label_completion` | No, usually one part of the text | words from the text, word limit | relate a detailed description to a diagram (machine, building, …) |
| 11 | Short-answer questions | `short_answer` | **Yes** | words or numbers from the text, word limit | find and understand specific factual information |

Definitions that must not drift:
- FALSE / NO: the statement **contradicts** the text / the writer's view or claim.
- NOT GIVEN: the statement neither agrees with nor contradicts it. Outside knowledge never counts.

## 3. Answer rules (official)

- Completion and short answers are **words taken from the text**. Going over the word limit loses the mark.
- Limit wording, e.g. "ONE WORD ONLY", "NO MORE THAN TWO WORDS AND/OR A NUMBER".
- Hyphenated words ("check-in") count as one word. Contracted words ("they're") are never tested.
- Numbers may be written as figures or as words (stated for short-answer questions).

## 4. What makes an item hard (research)

The official format says nothing per band: real tests are not levelled, the band comes from the raw score. Our levelled passages are a teaching device. What research says drives difficulty:

- **Text/item overlap.** In ETS studies of TOEFL, GRE and SAT reading (Freedle & Kostin 1993, 1996), lexical overlap between the item and the text was one of the strongest predictors of difficulty: the less the wording matches, the harder the item. Items whose answer is paraphrased **across several sentences** are harder than items paraphrasing one sentence.
- **Type of match.** Locating a stated fact < cycling through several places < integrating information < generating an inference (Kirsch & Mosenthal's document-literacy framework). Plausible distractors that reuse text words with a changed meaning raise difficulty.
- **Reading type.** IELTS research (Weir, Hawkey, Green & Devi 2009, IELTS Research Reports vol. 9; Khalifa & Weir 2009) separates careful vs expeditious (skim/scan) reading and local (one sentence) vs global (paragraph/text) comprehension. Harder items demand careful, global reading.
- **Vocabulary.** For 95% / 98% coverage of IELTS Academic passages a reader needs about the 4,000 / 9,000 most frequent word families (2025 SAGE Open study of 345 passages). Vocabulary breadth relates most to T/F/NG, depth to multiple choice, headings and sentence completion (Cambridge repository study of IELTS readers).

What this means for us:
- In **completion** types the answer is always verbatim text, by rule. Difficulty must come from the stem: the sentence, summary or table around the gap is a paraphrase, not a copy of the text.
- In **judgement, MC and matching** types the answer is a meaning. At higher bands the statement should share few content words with the evidence, need more than one sentence, or need an inference, and distractors should reuse text words with a changed meaning.

## 5. Bank audit (2026-12-07, 62 approved passages, 416 measured items)

Measured with a one-off script over `src/content/bank/*.json` (not in the repo; becomes a validator in section 6): share of the question's content words that also appear in its evidence quote ("overlap"), longest run of identical words, evidence spanning more than one sentence, and the text order of items in ordered types.

| Bands | Avg overlap | Near-verbatim (≥70%) | Paraphrased (<40%) | Copies 5+ words | Multi-sentence evidence |
|---|---|---|---|---|---|
| 4.0–5.0 | 0.48 | 23% | 36% | 16% | 5% |
| 5.5–6.5 | 0.35 | 16% | 56% | 13% | 1% |
| 7.0–7.5 | 0.16 | 2% | 89% | 3% | 12% |
| 8.0–9.0 | 0.17 | 3% | 89% | 6% | 16% |

- Paraphrase grows with band as it should: above band 7 almost no item copies the text.
- Weak spots: **sentence completion** (46% of stems copy 5+ words around the gap) and **short answer** (33%). Real items paraphrase the stem.
- Integration is thin: even at band 8–9 only 16% of items need more than one sentence; inference-tagged items are 1% (band 4–5), 8%, 19%, 25% (band 8–9).
- **Order rule broken 18 times in 14 passages** (9 short answer, 7 T/F/NG or Y/N/NG, 1 MC, 1 sentence completion; the official page states the order rule for MC, sentence endings, sentence completion and short answer, prep material for T/F/NG and Y/N/NG).
- Length: band 4 passages ~350 words, band 6 ~650, band 8–8.5 ~830. Real passages are ~700–900, so bands 4–5.5 are shorter than the real test (a deliberate scaffold; the mock only uses band 5.5+).
- Items per passage: 9.5 at band 4–5, ~12.6 above (real: ~13–14). Always 3 groups per passage.

## 6. Rules in force (approved and built 2026-12-07)

Code: `src/lib/content/standards.ts`, run by `validatePassage`, so every stored passage of the shared bank (seed, bank, generated) must pass. **Uploaded passages (feature 30) are exempt**: they are the uploader's own responsibility, private, and never validated or changed. `npm run content:audit` checks seed + bank without a database.

| Rule | Kind | Where |
|---|---|---|
| Text order in MC, T/F/NG, Y/N/NG, sentence endings, sentence completion, short answer (NOT GIVEN items have no position) | hard | `checkStandards` |
| Stem shares at most `maxCopiedRun(band)` consecutive words with its evidence: 7 below band 5, 5 at 5–5.5, 4 from band 6. Low levels are our scaffold below the real test's range | hard | `checkStandards` |
| From band 6, T/F/NG, Y/N/NG and MC statements reuse at most 70% of the evidence's content words | hard | `checkStandards` |
| "more than once" in the instructions exactly when options can be reused | hard | `checkStandards` |
| Summary-type answers from one part of the text (at most 3 neighbouring paragraphs) | warning only (official: "usually") | `standardsWarnings` |
| All of the above, plus "at least a third of the items need two sentences or an inference" from band 6.5 | prompt | `generation/prompts.ts` |
| Mock: 2,150–2,750 words in total and at least one argumentative passage (one with a Y/N/NG group) | preferred in selection, penalty when the bank cannot meet it | `selectMockPassages` |
| Numbers accepted as figures or words; the word limit counts what was typed | hard | `grading.ts` |

Bank after the fixes: 0 problems in 63 passages; 18 items reordered (answers unchanged), 65 stems paraphrased (3 seed, 62 bank); 4 warnings left (tables/notes/diagram spanning 4–6 paragraphs). Existing databases get the new wording with `npm run content:sync` (in place, history kept).

Not done yet:
- Done 2026-12-07: blind verifier re-run on the 41 changed bank passages (`npx tsx --env-file=.env.local scripts/reverify-bank.ts --run`, $0.26): 476/482 agree (98.8%). The 6 misses were valid alternative answers, not wrong keys: 5 were added to `acceptedAnswers` (the DB takes them with `content:sync -- --write`, which now allows a list that only gains entries); 1 ("a single standard time", 4 words) breaks the word limit, so the key stays.
- Glossary for technical terms and real diagram images (content contract change).
- Integration items: still few at band 8–9 in the existing bank; new passages get the prompt rule.

Sources: [ielts.org Academic Reading format](https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-reading), [ielts.org scoring in detail](https://ielts.org/organisations/ielts-for-organisations/ielts-scoring-in-detail), [Weir et al. 2009, IELTS Research Report](https://ielts.org/researchers/our-research/research-reports/the-cognitive-processes-underlying-the-academic-reading-construct-as-measured-by-ielts), [Freedle & Kostin, ETS report](https://www.ets.org/research/policy_research_reports/publications/report/1993/hybg.html), [vocabulary breadth and depth in IELTS reading](https://www.repository.cam.ac.uk/handle/1810/304317), [lexical demands of IELTS passages, SAGE Open 2025](https://ideas.repec.org/a/sae/sagope/v15y2025i3p21582440251362269.html).
