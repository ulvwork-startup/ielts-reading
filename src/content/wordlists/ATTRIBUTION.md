# Word list attribution

`ngsl.json` and `nawl.json` are derived from (re-formatted, not changed in content):

- **New General Service List (NGSL) 1.2** by Browne, C., Culligan, B., and Phillips, J.
  Licensed under the [Creative Commons Attribution-ShareAlike 4.0 International License](https://creativecommons.org/licenses/by-sa/4.0/).
  Browne, C., Culligan, B. (2013). The New General Service List. Retrieved from https://www.newgeneralservicelist.com
- **New Academic Word List (NAWL) 1.2** by Browne, C., Culligan, B., and Phillips, J.
  Licensed under the [Creative Commons Attribution-ShareAlike 4.0 International License](https://creativecommons.org/licenses/by-sa/4.0/).
  Browne, C., Culligan, B. (2013). The New Academic Word List. Retrieved from https://www.newgeneralservicelist.com

License verified on the official pages on 2026-11-29.

Changes made: converted from the official CSV files (`*_stats.csv` for frequency rank, `*_lemmatized_for_research.csv`
for word forms) into JSON arrays of word families ordered by rank; dropped a few mis-encoded accented forms.
Regenerate with `npx tsx scripts/build-wordlists.ts <folder with the CSVs>`.

Under ShareAlike, these two JSON files (and any changed versions of them) stay under CC BY-SA 4.0.
The app's own code is not a derivative of the lists and is not covered by this license.

## CEFR levels

- `cefr-j.json` (A1–B2) is derived from **The CEFR-J Wordlist Version 1.5**, compiled by Yukio Tono, Tokyo University of Foreign Studies.
  Retrieved from http://www.cefr-j.org/download.html through https://github.com/openlanguageprofiles/olp-en-cefrj.
  Free for research and commercial use, provided the dataset is cited. Copyright: Tono Laboratory, TUFS.
- `octanove-c1c2.json` (C1–C2) is derived from the **Octanove Vocabulary Profile C1/C2 (ver 1.0)** by Octanove Labs, from the same repository.
  Licensed under the [Creative Commons Attribution-ShareAlike 4.0 International License](https://creativecommons.org/licenses/by-sa/4.0/);
  this file stays under the same license.

Terms checked in the repository README on 2026-12-22.

Changes made: converted from CSV to JSON; only the word and its lowest level are kept (part of speech dropped, spelling variants split).
Regenerate with `npx tsx scripts/build-cefr.ts <clone of the repository>`.
