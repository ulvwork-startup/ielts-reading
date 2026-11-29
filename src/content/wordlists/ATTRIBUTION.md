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
