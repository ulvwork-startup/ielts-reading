/**
 * Builds src/content/wordlists/{ngsl,nawl}.json from the official NGSL/NAWL 1.2 CSV files.
 *
 * Source files (CC BY-SA 4.0, https://www.newgeneralservicelist.com):
 *   https://www.newgeneralservicelist.com/s/NGSL_12_stats.csv
 *   https://www.newgeneralservicelist.com/s/NGSL_12_lemmatized_for_research.csv
 *   https://www.newgeneralservicelist.com/s/NAWL_12_stats.csv
 *   https://www.newgeneralservicelist.com/s/NAWL_12_lemmatized_for_research.csv
 *
 * Usage: npx tsx scripts/build-wordlists.ts <folder with the 4 CSV files>
 * Output: an array of word families ordered by frequency rank; each family is [headword, ...forms].
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const dir = process.argv[2];
if (!dir) {
  console.error("Usage: npx tsx scripts/build-wordlists.ts <folder>");
  process.exit(1);
}

const read = (file: string) =>
  readFileSync(path.join(dir, file), "latin1")
    .replace(/^﻿|^ï»¿/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("##"));

/** Keeps plain a–z words only (drops a few mis-encoded accented variants such as "régime"). */
const clean = (w: string) => w.trim().toLowerCase();
const isPlain = (w: string) => /^[a-z][a-z'-]*$/.test(w);

function build(statsFile: string, formsFile: string, rankColumn: string) {
  const [header, ...rows] = read(statsFile);
  const cols = header.split(",").map((c) => c.trim());
  const wordIdx = 0;
  const rankIdx = cols.indexOf(rankColumn);
  if (rankIdx === -1) throw new Error(`${statsFile}: no "${rankColumn}" column in ${cols.join(",")}`);
  const rank = new Map(rows.map((r) => r.split(",")).map((c) => [clean(c[wordIdx]), Number(c[rankIdx])]));

  const families = read(formsFile).map((line) => {
    const forms = line.split(",").map(clean).filter(isPlain);
    return [...new Set(forms)];
  });
  // The stats file sometimes ranks a different form of the family (e.g. "criterion" vs "criteria").
  const rankOf = (f: string[]) => f.map((w) => rank.get(w)).find((r) => r !== undefined);
  const missing = families.filter((f) => f.length > 0 && rankOf(f) === undefined);
  if (missing.length > 0) console.warn(`${formsFile}: ${missing.length} families without rank: ${missing.map((f) => f[0]).join(", ")}`);

  // Families on the list but missing from the stats file are kept, ranked last.
  return families
    .filter((f) => f.length > 0)
    .sort((a, b) => (rankOf(a) ?? Infinity) - (rankOf(b) ?? Infinity));
}

const out = path.join("src", "content", "wordlists");
const ngsl = build("NGSL_12_stats.csv", "NGSL_12_lemmatized_for_research.csv", "SFI Rank");
const nawl = build("NAWL_12_stats.csv", "NAWL_12_lemmatized_for_research.csv", "Rank");
writeFileSync(path.join(out, "ngsl.json"), JSON.stringify(ngsl) + "\n");
writeFileSync(path.join(out, "nawl.json"), JSON.stringify(nawl) + "\n");
console.log(`NGSL: ${ngsl.length} families, ${ngsl.flat().length} forms`);
console.log(`NAWL: ${nawl.length} families, ${nawl.flat().length} forms`);
