# Dictionary attribution

`oewn.json` is derived from **Open English WordNet, 2025 edition**
(https://github.com/globalwordnet/english-wordnet, release `2025-edition`, file `english-wordnet-2025-json.zip`).

- Open English WordNet: Copyright (c) 2019-present, The Open English WordNet Team.
  Licensed under the [Creative Commons Attribution 4.0 International License](https://creativecommons.org/licenses/by/4.0/).
  McCrae, J. P., Rademaker, A., Bond, F., Rudnicka, E., & Fellbaum, C. (2019). English WordNet 2019 – An Open-Source WordNet for English.
- It is derived from **Princeton WordNet**: WordNet 3.1 Copyright 2011 by Princeton University. All rights reserved.
  The Princeton notice and disclaimer must stay with every copy: see `WNDB_License.txt` (kept unchanged).
- Full license text as distributed with the release: `LICENSE-OEWN.md` (kept unchanged).

License checked on the release files on 2026-11-30.

**Changes made** (by `scripts/build-dictionary.ts`): kept only single-word lemmas that the app can meet (every word in the
passages, plus every NGSL and NAWL word form); for each lemma, up to 3 senses per part of speech in WordNet order, the first
definition and one example of at most 140 characters per sense, and one IPA pronunciation; satellite adjectives merged into
adjectives; added a form → lemma index (irregular forms from WordNet, regular inflections by WordNet's detachment rules,
NGSL/NAWL word families). Definitions and examples themselves are not edited.

Rebuild: `npx tsx scripts/build-dictionary.ts <folder with the unzipped JSON release>`.
