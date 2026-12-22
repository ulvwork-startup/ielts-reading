/**
 * Builds src/content/wordlists/{cefr-j,octanove-c1c2}.json: word → lowest CEFR level on the list.
 * Source: https://github.com/openlanguageprofiles/olp-en-cefrj (licences in wordlists/ATTRIBUTION.md).
 * Usage: npx tsx scripts/build-cefr.ts <clone of that repository>
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const dir = process.argv[2];
if (!dir) {
  console.error("Usage: npx tsx scripts/build-cefr.ts <folder with the CSV files>");
  process.exit(1);
}

const ORDER = ["A1", "A2", "B1", "B2", "C1", "C2"];

function build(csv: string, out: string) {
  const levels: Record<string, string> = {};
  const rows = readFileSync(path.join(dir, csv), "utf8").replace(/^﻿/, "").split(/\r?\n/).slice(1);
  for (const row of rows) {
    // The first three columns (headword, pos, CEFR) are never quoted.
    const [headword, , level] = row.split(",");
    if (!ORDER.includes(level)) continue;
    for (const form of headword.toLowerCase().split("/").map((w) => w.trim()).filter(Boolean))
      if (!levels[form] || ORDER.indexOf(level) < ORDER.indexOf(levels[form])) levels[form] = level;
  }
  const sorted = Object.fromEntries(Object.entries(levels).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(path.join("src", "content", "wordlists", out), JSON.stringify(sorted) + "\n");
  console.log(`${out}: ${Object.keys(sorted).length} words`);
}

build("cefrj-vocabulary-profile-1.5.csv", "cefr-j.json");
build("octanove-vocabulary-profile-c1c2-1.0.csv", "octanove-c1c2.json");
