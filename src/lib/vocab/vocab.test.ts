import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SEED_PASSAGES } from "@/content/seed";
import ngsl from "@/content/wordlists/ngsl.json";
import { lookupWord, primaryDefinition } from "./dictionary";
import { formatInterval } from "./grades";
import { buildDrill, MAX_SHARED, toPublicDrill, contentWords } from "./paraphrase";
import { newCard, previewIntervals, reviewCard } from "./srs";
import { baseCandidates, normalizeWord, sentenceAt, splitSentences, wordAt, wordSpans } from "./words";

describe("words", () => {
  it("finds words with their offsets, keeping inner hyphens and apostrophes", () => {
    expect(wordSpans("Bees' well-known nests aren't new.").map((w) => w.word)).toEqual(["Bees", "well-known", "nests", "aren't", "new"]);
    const text = "Wild bees nest alone.";
    expect(wordAt(text, 6)?.word).toBe("bees");
    expect(wordAt(text, 9)?.word).toBe("bees"); // right after the word
    expect(wordAt(text, 4)?.word).toBe("Wild");
  });

  it("normalises for lookup", () => {
    expect(normalizeWord("City’s")).toBe("city");
    expect(normalizeWord("Studies")).toBe("studies");
  });

  it("splits sentences without breaking at abbreviations or decimals", () => {
    const s = splitSentences("Prices rose by 2.5 per cent in 2020. Dr. Lee disagreed, e.g. in a report. Was it true? Yes.");
    expect(s.map((x) => x.text)).toEqual(["Prices rose by 2.5 per cent in 2020.", "Dr. Lee disagreed, e.g. in a report.", "Was it true?", "Yes."]);
    const text = "First one. Second one here.";
    expect(sentenceAt(text, text.indexOf("here"))).toBe("Second one here.");
  });

  it("proposes base forms for inflections", () => {
    expect(baseCandidates("studies")).toContain("study");
    expect(baseCandidates("stopped")).toContain("stop");
    expect(baseCandidates("making")).toContain("make");
    expect(baseCandidates("bigger")).toContain("big");
  });
});

describe("dictionary (Open English WordNet)", () => {
  it("ships the license and attribution with the data", () => {
    const dir = path.join(process.cwd(), "src", "content", "dictionary");
    for (const f of ["oewn.json", "ATTRIBUTION.md", "LICENSE-OEWN.md", "WNDB_License.txt"]) expect(existsSync(path.join(dir, f))).toBe(true);
    expect(readFileSync(path.join(dir, "ATTRIBUTION.md"), "utf8")).toMatch(/CC BY 4\.0|Creative Commons Attribution 4\.0/);
    expect(readFileSync(path.join(dir, "WNDB_License.txt"), "utf8")).toMatch(/Princeton University/);
    // Small enough to keep in the repo and load on the server.
    expect(statSync(path.join(dir, "oewn.json")).size).toBeLessThan(4_000_000);
  });

  it("finds the lemma and part of speech of inflected and irregular forms", () => {
    const studied = lookupWord("studied");
    expect(studied.entries[0].lemma).toBe("study");
    expect(studied.entries[0].senses[0].pos).toBe("v");
    expect(lookupWord("went").entries[0]).toMatchObject({ lemma: "go" });
    expect(lookupWord("went").entries[0].senses[0].pos).toBe("v");
    expect(lookupWord("mice").entries[0].lemma).toBe("mouse");
    expect(lookupWord("Colour").entries[0].lemma).toBe("colour");
    expect(lookupWord("quickly").entries[0].senses[0].posLabel).toBe("adverb");
  });

  it("uses the neighbouring words to choose noun or verb first", () => {
    expect(lookupWord("studies", { prev: "the" }).entries[0].senses[0].pos).toBe("n");
    expect(lookupWord("studies", { prev: "she", next: "the" }).entries[0].senses[0].pos).toBe("v");
    expect(lookupWord("plants", { prev: "often" }).entries[0].senses[0].pos).toBe("v");
  });

  it("returns nothing for names and non-words", () => {
    expect(lookupWord("Zxqwy").entries).toEqual([]);
  });

  it("covers almost all NGSL headwords and every content word in the seed passages", () => {
    const heads = (ngsl as string[][]).map((f) => f[0]);
    const found = heads.filter((h) => lookupWord(h).entries.length > 0).length;
    expect(found / heads.length).toBeGreaterThan(0.95);
    const words = SEED_PASSAGES.flatMap((p) => p.paragraphs.flatMap((x) => contentWords(x.text)));
    const missing = [...new Set(words)].filter((w) => lookupWord(w).entries.length === 0);
    expect(missing.length / new Set(words).size).toBeLessThan(0.05);
  });

  it("gives a primary definition for the card", () => {
    expect(primaryDefinition(lookupWord("nests"))).toMatchObject({ lemma: "nest" });
    expect(primaryDefinition(lookupWord("Zxqwy"))).toBeNull();
  });
});

describe("spaced repetition (FSRS)", () => {
  const t0 = new Date("2026-11-30T10:00:00Z");

  it("makes new cards due now and schedules them by rating", async () => {
    const { card, due } = await newCard(t0);
    expect(due.getTime()).toBe(t0.getTime());
    const good = await reviewCard(card, 3, t0);
    const again = await reviewCard(card, 1, t0);
    const easy = await reviewCard(card, 4, t0);
    expect(again.due.getTime()).toBeLessThan(good.due.getTime());
    expect(good.due.getTime()).toBeLessThan(easy.due.getTime());
    expect(good.due.getTime() - t0.getTime()).toBeGreaterThan(24 * 3600 * 1000);
  });

  it("works from stored JSON and grows the interval after a second success", async () => {
    const { card } = await newCard(t0);
    const first = await reviewCard(JSON.parse(JSON.stringify(card)), 3, t0);
    const second = await reviewCard(JSON.parse(JSON.stringify(first.card)), 3, first.due);
    expect(second.due.getTime() - first.due.getTime()).toBeGreaterThan(first.due.getTime() - t0.getTime());
    expect((second.card as { reps: number }).reps).toBe(2);
    expect(second.revlog).toMatchObject({ rating: 3 });
  });

  it("previews the interval for each button", async () => {
    const { card } = await newCard(t0);
    const p = await previewIntervals(card, t0);
    expect(p[1]).toBeLessThan(p[3]);
    expect(formatInterval(p[1])).toMatch(/min/);
    expect(formatInterval(5 * 24 * 3600 * 1000)).toBe("5 d");
  });
});

describe("paraphrase drills", () => {
  const all = SEED_PASSAGES.flatMap((p) => p.questionGroups.flatMap((g) => g.items.map((item) => ({ p, g, item }))));

  it("puts the evidence sentence among 4 shuffled sentences, reproducibly", () => {
    const made = all.map(({ p, g, item }) => ({ p, g, item, d: buildDrill(p, g, item, 42) })).filter((x) => x.d);
    expect(made.length).toBeGreaterThan(3);
    for (const { p, g, item, d } of made) {
      expect(d!.candidates).toHaveLength(4);
      expect(new Set(d!.candidates).size).toBe(4);
      expect(d!.candidates[d!.correct]).toContain(item.evidence[0].quote.slice(0, 30));
      // Same seed → same drill, so the server can check an answer without storing anything.
      const again = buildDrill(p, g, item, 42)!;
      expect(again.candidates).toEqual(d!.candidates);
    }
  });

  it("skips items without evidence (NOT GIVEN) and questions that copy the text", () => {
    const notGiven = all.find(({ item }) => item.evidence.length === 0)!;
    expect(buildDrill(notGiven.p, notGiven.g, notGiven.item, 1)).toBeNull();
    for (const { p, g, item } of all) {
      const d = buildDrill(p, g, item, 3);
      if (!d) continue;
      const promptWords = new Set(contentWords(d.prompt));
      expect(d.shared.length / promptWords.size).toBeLessThanOrEqual(MAX_SHARED);
    }
  });

  it("sends no answer to the browser", () => {
    const { p, g, item } = all.find(({ p, g, item }) => buildDrill(p, g, item, 5))!;
    const pub = toPublicDrill(buildDrill(p, g, item, 5)!);
    expect(Object.keys(pub).sort()).toEqual(["candidates", "prompt"]);
    expect(JSON.stringify(pub)).not.toMatch(/correct|shared|evidence/);
  });

});
