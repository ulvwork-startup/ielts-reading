/**
 * Re-estimates IRT item difficulties from stored answers (feature 1).
 * Usage: npm run irt:calibrate [-- --min 3]
 * Items with fewer answers than --min keep the prior estimate from their passage band, type and sub-skill.
 */
import { createDb, DEFAULT_DATABASE_URL } from "../src/db/client";
import { calibrateBank } from "../src/db/placement";

const i = process.argv.indexOf("--min");
const minResponses = i > -1 ? Number(process.argv[i + 1]) : undefined;
const url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;

calibrateBank(createDb(url), { minResponses }).then(
  (r) =>
    console.log(
      `Calibrated ${r.calibrated} of ${r.items} items from ${r.responses} answers by ${r.persons} learner(s) in ${url}.` +
        (r.calibrated === 0 ? " Not enough answers yet: the prior estimates stay in use." : ""),
    ),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
