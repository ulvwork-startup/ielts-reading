import { eq, sql } from "drizzle-orm";
import { passages } from "./schema";

/**
 * The shared bank = approved passages. Uploaded passages (feature 30) are "private" and never match,
 * so every shared query (library, mock, speed, coach, placement, level path, lessons, teacher's passage list)
 * filters with `inBank`. Bank passages always have a band and a track, so these columns are typed non-null.
 */
export const inBank = eq(passages.status, "approved");

/** passages.difficulty for queries already filtered with `inBank` (never null there). */
export const bankBand = sql<number>`${passages.difficulty}`.mapWith(Number);
