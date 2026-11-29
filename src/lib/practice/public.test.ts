import { describe, expect, it } from "vitest";
import { SEED_PASSAGES } from "@/content/seed";
import { countWords } from "../content/text";
import { toPublicPassage } from "./public";

const withCount = (p: (typeof SEED_PASSAGES)[number]) => ({
  ...p,
  wordCount: countWords(p.paragraphs.map((x) => x.text).join(" ")),
});

describe("toPublicPassage (answer leak protection)", () => {
  it.each(SEED_PASSAGES.map((p) => [p.slug, p] as const))("%s: no answers or evidence reach the client", (_s, p) => {
    const json = JSON.stringify(toPublicPassage(withCount(p)));
    expect(json).not.toMatch(/"answer"\s*:/);
    expect(json).not.toMatch(/"acceptedAnswers"\s*:/);
    expect(json).not.toMatch(/"evidence"\s*:/);
  });

  it("keeps everything needed to answer", () => {
    const pub = toPublicPassage(withCount(SEED_PASSAGES[1]));
    expect(pub.paragraphs).toHaveLength(6);
    const mc = pub.questionGroups[3];
    expect(mc.type).toBe("multiple_choice");
    if (mc.type !== "multiple_choice") return;
    expect(mc.selectCount).toBe(2);
    expect(mc.items[0].options).toHaveLength(5);
    const bank = pub.questionGroups[1];
    if (bank.type !== "summary_completion") throw new Error("fixture");
    expect(bank.wordBank).toHaveLength(8);
    expect(bank.text).toContain("{{5}}");
  });

  it("does not mutate the original passage", () => {
    const p = withCount(SEED_PASSAGES[0]);
    toPublicPassage(p);
    expect("answer" in p.questionGroups[0].items[0]).toBe(true);
  });
});
