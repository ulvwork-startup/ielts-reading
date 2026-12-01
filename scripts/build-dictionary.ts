/**
 * Builds src/content/dictionary/oewn.json from the Open English WordNet JSON release (features 5, 6).
 * Usage: npx tsx scripts/build-dictionary.ts <folder with entries-*.json and the synset *.json files>
 * Download: https://github.com/globalwordnet/english-wordnet/releases (english-wordnet-YYYY-json.zip)
 *
 * Only words the app can meet are kept: every word in the passages (hand-written + bank) and every
 * form in NGSL and NAWL. Per lemma: up to 3 senses per part of speech (WordNet frequency order),
 * each with one short example.
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { loadBank } from "../src/content/bank";
import { SEED_PASSAGES } from "../src/content/seed";
import nawl from "../src/content/wordlists/nawl.json";
import ngsl from "../src/content/wordlists/ngsl.json";
import type { DictEntry, DictionaryFile, Sense } from "../src/lib/vocab/dictionary-types";
import { baseCandidates, normalizeWord, wordSpans, type WordPos } from "../src/lib/vocab/words";

const MAX_SENSES = 3;
const MAX_EXAMPLE = 140;

const dir = process.argv[2];
if (!dir) {
  console.error("Usage: npx tsx scripts/build-dictionary.ts <oewn json folder>");
  process.exit(1);
}

type Synset = { definition?: string[]; example?: (string | { text: string })[]; partOfSpeech: string };
type RawPos = { sense: { synset: string }[]; form?: string[]; pronunciation?: { value: string; variety?: string }[] };

const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const synsets = new Map<string, Synset>();
for (const f of files.filter((f) => !f.startsWith("entries") && f !== "frames.json"))
  for (const [id, s] of Object.entries(JSON.parse(readFileSync(path.join(dir, f), "utf8")) as Record<string, Synset>)) synsets.set(id, s);

const entries = new Map<string, Record<string, RawPos>>();
for (const f of files.filter((f) => f.startsWith("entries")))
  for (const [lemma, byPos] of Object.entries(JSON.parse(readFileSync(path.join(dir, f), "utf8")) as Record<string, Record<string, RawPos>>)) {
    if (/\s/.test(lemma)) continue; // tap-a-word looks up single words
    const key = lemma.toLowerCase();
    // Prefer the lower-case entry ("china" the material over "China" the country) but keep proper nouns if that is all there is.
    if (!entries.has(key) || lemma === key) entries.set(key, byPos);
  }

// Irregular forms (mice → mouse, went → go).
const irregular = new Map<string, Set<string>>();
for (const [lemma, byPos] of entries)
  for (const raw of Object.values(byPos))
    for (const form of raw.form ?? []) {
      const f = form.toLowerCase();
      if (!irregular.has(f)) irregular.set(f, new Set());
      irregular.get(f)!.add(lemma);
    }

// Words the app can meet.
const targets = new Set<string>();
const passages = [...SEED_PASSAGES, ...loadBank().map((b) => b.passage)];
for (const p of passages)
  for (const para of p.paragraphs)
    for (const s of wordSpans(para.text)) {
      const w = normalizeWord(s.word);
      targets.add(w);
      if (w.includes("-")) for (const part of w.split("-")) targets.add(part);
    }
const familyHead = new Map<string, string>();
for (const family of [...(ngsl as string[][]), ...(nawl as string[][])])
  for (const form of family) {
    targets.add(form);
    if (!familyHead.has(form)) familyHead.set(form, family[0]);
  }

/** WordNet lemmas a form can belong to, most likely first. */
function lemmasOf(form: string): string[] {
  const out: string[] = [];
  const add = (l: string | undefined) => l && entries.has(l) && !out.includes(l) && out.push(l);
  // "stopped", "building", "bigger": in running text these are usually inflections, so the base comes first.
  const inflected = /(ed|ing|er|est)$/.test(form);
  if (!inflected) add(form);
  for (const l of irregular.get(form) ?? []) add(l);
  for (const c of baseCandidates(form).slice(1)) add(c);
  add(familyHead.get(form));
  add(form);
  return out.slice(0, 2);
}

const POS_MAP: Record<string, WordPos> = { n: "n", v: "v", a: "a", s: "a", r: "r" };

function buildEntry(lemma: string): DictEntry {
  const entry: DictEntry = { pos: {} };
  for (const [rawPos, raw] of Object.entries(entries.get(lemma)!)) {
    const pos = POS_MAP[rawPos];
    if (!pos) continue;
    if (!entry.ipa) entry.ipa = (raw.pronunciation?.find((p) => p.variety === "GB") ?? raw.pronunciation?.[0])?.value;
    const senses: Sense[] = entry.pos[pos] ?? [];
    for (const { synset } of raw.sense) {
      if (senses.length >= MAX_SENSES) break;
      const s = synsets.get(synset);
      const d = s?.definition?.[0];
      if (!d || senses.some((x) => x.d === d)) continue;
      const ex = (s.example ?? []).map((e) => (typeof e === "string" ? e : e.text)).find((e) => e.length <= MAX_EXAMPLE);
      senses.push(ex ? { d, x: ex } : { d });
    }
    if (senses.length) entry.pos[pos] = senses;
  }
  return entry;
}

const words: Record<string, DictEntry> = {};
const forms: Record<string, string[]> = {};
let missing = 0;
for (const t of [...targets].sort()) {
  const lemmas = lemmasOf(t);
  if (lemmas.length === 0) {
    missing++;
    continue;
  }
  for (const l of lemmas) if (!words[l]) words[l] = buildEntry(l);
  if (lemmas[0] !== t || lemmas.length > 1) forms[t] = lemmas;
}
for (const [l, e] of Object.entries(words)) if (Object.keys(e.pos).length === 0) delete words[l];

const out: DictionaryFile = {
  source: "Open English WordNet 2025 (CC BY 4.0), derived from Princeton WordNet 3.0 — see ATTRIBUTION.md",
  words: Object.fromEntries(Object.entries(words).sort(([a], [b]) => a.localeCompare(b))),
  forms,
};
const target = path.join("src", "content", "dictionary", "oewn.json");
mkdirSync(path.dirname(target), { recursive: true });
writeFileSync(target, JSON.stringify(out));
console.log(
  `Wrote ${target}: ${Object.keys(out.words).length} lemmas, ${Object.keys(forms).length} form links; ` +
    `${targets.size} target forms, ${missing} not in WordNet (names, numbers, rare forms).`,
);
