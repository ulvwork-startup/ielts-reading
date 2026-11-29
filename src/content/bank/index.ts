import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { PassageStatus } from "../../db/schema";
import { PassageSchema, type Passage } from "../../lib/content/schema";
import type { GenerationRecord } from "../../lib/generation/types";

export type BankEntry = { status: PassageStatus; generation: GenerationRecord | null; passage: Passage };

/** Generated passages exported by `npm run content:export` (one JSON file per passage). Server/scripts only. */
export function loadBank(dir = path.join(process.cwd(), "src", "content", "bank")): BankEntry[] {
  let files: string[];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith(".json"));
  } catch {
    return [];
  }
  return files.sort().map((file) => {
    const raw = JSON.parse(readFileSync(path.join(dir, file), "utf8")) as BankEntry;
    return { status: raw.status, generation: raw.generation ?? null, passage: PassageSchema.parse(raw.passage) };
  });
}
