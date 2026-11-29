import { describe, expect, it } from "vitest";
import { SEED_PASSAGES } from "@/content/seed";
import nawl from "@/content/wordlists/nawl.json";
import ngsl from "@/content/wordlists/ngsl.json";
import { bandOf, estimateDifficulty, lexicalProfile, vocabularyNeeded } from "./lexical";

describe("word lists", () => {
  it("contain NGSL 1.2 (2809 families) and NAWL 1.2 (~960 families), ordered by rank", () => {
    expect(ngsl).toHaveLength(2809);
    expect(nawl.length).toBeGreaterThanOrEqual(957);
    expect(ngsl[0][0]).toBe("the");
    expect(ngsl[1]).toContain("was");
  });
});

describe("bandOf", () => {
  it("places words in frequency bands", () => {
    expect(bandOf("the")).toBe("k1");
    expect(bandOf("Was")).toBe("k1");
    expect(bandOf("obtained")).toBe("academic");
    expect(bandOf("zxqv")).toBe("offList");
  });
});

describe("lexicalProfile", () => {
  it("counts coverage cumulatively", () => {
    const p = lexicalProfile(["The study obtained data. The zxqv was big."]);
    expect(p.tokens).toBe(8);
    expect(p.counts.offList).toBe(1);
    expect(p.coverage.academic).toBeCloseTo(7 / 8);
    expect(p.coverage.k1).toBeLessThanOrEqual(p.coverage.k2);
    expect(p.offListWords).toEqual(["zxqv"]);
    expect(p.sentences).toBe(2);
  });

  it("treats names as proper nouns, even at the start of a sentence", () => {
    const p = lexicalProfile(["Ebbinghaus studied memory. Later, Ebbinghaus wrote a book."]);
    expect(p.properNouns).toBe(2);
    expect(p.offListWords).not.toContain("ebbinghaus");
  });

  it("knows number words", () => {
    expect(lexicalProfile(["Twenty people came in the twentieth year."]).counts.offList).toBe(0);
  });

  it("counts repeated topic words once per type", () => {
    const p = lexicalProfile(["The bee and the bees and more bees."]);
    expect(p.counts.offList).toBe(3);
    expect(p.offListTypeShare).toBeCloseTo(1 / 4); // the, and, more, bee*
  });
});

describe("difficulty", () => {
  const simple = lexicalProfile([
    "The man has a big house. He lives there with his family. They like to walk in the park on Sunday.",
  ]);
  const academic = lexicalProfile([
    "Notwithstanding considerable methodological heterogeneity, longitudinal investigations of mnemonic consolidation suggest that interleaved retrieval attenuates proactive interference, thereby augmenting retention across protracted intervals that would otherwise precipitate substantial decrement.",
  ]);

  it("rates academic, rare-word, long-sentence text harder than plain text", () => {
    expect(estimateDifficulty(simple)).toBeLessThan(estimateDifficulty(academic));
    expect(estimateDifficulty(simple)).toBeGreaterThanOrEqual(4);
    expect(estimateDifficulty(academic)).toBeLessThanOrEqual(9);
  });

  it("reports the word list needed for 95% and 98% coverage", () => {
    expect(vocabularyNeeded(simple, 0.95)).toBe("k1");
    expect(vocabularyNeeded(academic, 0.98)).toBe("beyond");
  });

  it("gives every seed passage an estimate in range", () => {
    for (const s of SEED_PASSAGES) {
      const d = estimateDifficulty(lexicalProfile(s.paragraphs.map((p) => p.text)));
      expect(d).toBeGreaterThanOrEqual(4);
      expect(d).toBeLessThanOrEqual(9);
      expect(d % 0.5).toBe(0);
    }
  });
});
