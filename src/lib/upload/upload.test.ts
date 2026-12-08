import { describe, expect, it } from "vitest";
import { QuestionGroupSchema } from "../content/schema";
import { gradePassage } from "../practice/grading";
import { generateUploadQuestions, MOCK_QUESTIONS, MOCK_READ, readMessages, readQuestions, readUpload, type UploadModels } from "./models";
import { draftQuestionProblems, draftToGroups, emptyDraftQuestion, groupsToDraft, type DraftQuestion } from "./own-questions";
import { joinParagraphs, labelParagraphs, splitParagraphs } from "./paragraphs";
import { checkUploadedStructure, UploadedPassageSchema } from "./schema";
import { sniffType } from "./sniff";

process.env.UPLOAD_MOCK = "1";

describe("paragraphs", () => {
  it("splits on blank lines, joins a photo's line breaks, and labels A, B, C", () => {
    expect(splitParagraphs("One line\nsame paragraph.\n\n  Two.  \n\n\n")).toEqual(["One line same paragraph.", "Two."]);
    expect(splitParagraphs(joinParagraphs(["a b", "c"]))).toEqual(["a b", "c"]);
    expect(labelParagraphs(["x", "y"])).toEqual([
      { label: "A", text: "x" },
      { label: "B", text: "y" },
    ]);
  });
});

describe("file type", () => {
  it("trusts the bytes, not the name", () => {
    expect(sniffType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("image/jpeg");
    expect(sniffType(new TextEncoder().encode("%PDF-1.7 rest of file"))).toBe("application/pdf");
    expect(sniffType(new TextEncoder().encode("<html><script>alert(1)</script>"))).toBeNull();
  });
});

describe("book questions (path 1)", () => {
  const q = (patch: Partial<DraftQuestion>): DraftQuestion => ({ ...emptyDraftQuestion(patch.kind), ...patch });

  it("turns each kind into a valid question group, numbered in order", () => {
    const groups = draftToGroups([
      q({ kind: "tfng", prompt: "A", answer: "true" }),
      q({ kind: "tfng", prompt: "B", answer: "ng" }),
      q({ kind: "mc", prompt: "C?", options: ["x", "y", "z"], answer: "b" }),
      q({ kind: "text", prompt: "D?", answer: "red / crimson", maxWords: 2 }),
      q({ kind: "paragraph", prompt: "E", answer: "c" }),
      q({ kind: "ynng", prompt: "F", answer: "NO" }),
    ]);
    expect(groups.map((g) => g.type)).toEqual(["true_false_not_given", "multiple_choice", "short_answer", "matching_information", "yes_no_not_given"]);
    for (const g of groups) expect(QuestionGroupSchema.safeParse(g).success).toBe(true);
    expect(groups.flatMap((g) => g.items.map((i) => i.number))).toEqual([1, 2, 3, 4, 5, 6]);
    const short = groups[2].items[0] as { acceptedAnswers: string[] };
    expect(short.acceptedAnswers).toEqual(["red", "crimson"]);
    // Graded like any passage.
    const r = gradePassage({ questionGroups: groups }, { 1: "TRUE", 2: "NOT_GIVEN", 3: ["B"], 4: "crimson", 5: "C", 6: "YES" });
    expect(r.results.map((x) => x.correct)).toEqual([true, true, true, true, true, false]);
  });

  it("asks only for what is needed: a prompt, a valid answer, 3+ options; evidence optional", () => {
    expect(draftQuestionProblems(q({ kind: "tfng", prompt: "A", answer: "maybe" }), 1, 3)).toEqual(["Question 1: the answer must be TRUE, FALSE or NOT GIVEN."]);
    expect(draftQuestionProblems(q({ kind: "mc", prompt: "Q", options: ["a", "b"], answer: "A" }), 2, 3)[0]).toMatch(/3 options/);
    expect(draftQuestionProblems(q({ kind: "paragraph", prompt: "Q", answer: "F" }), 3, 3)[0]).toMatch(/paragraph letter \(A–C\)/);
    expect(draftQuestionProblems(q({ kind: "text", prompt: "Q", answer: "x" }), 4, 3)).toEqual([]);
    // Evidence is stored as typed, even if it is not in the text (the uploader is responsible).
    const g = draftToGroups([q({ kind: "tfng", prompt: "A", answer: "TRUE", evidenceParagraph: "b", evidenceQuote: "not really in the text" })]);
    expect(g[0].items[0].evidence).toEqual([{ paragraph: "B", quote: "not really in the text" }]);
  });

  it("round-trips through the editor", () => {
    expect(draftToGroups(groupsToDraft(draftToGroups(MOCK_QUESTIONS)))).toEqual(draftToGroups(MOCK_QUESTIONS));
  });
});

describe("loose uploaded-passage contract", () => {
  it("accepts what the strict bank contract rejects, refuses only what breaks the app", () => {
    const passage = {
      slug: "own-abc",
      title: "T",
      paragraphs: labelParagraphs(["Text."]),
      questionGroups: draftToGroups([emptyDraftQuestion("tfng")].map((x) => ({ ...x, prompt: "S", answer: "TRUE" }))),
    };
    const parsed = UploadedPassageSchema.parse(passage);
    expect(checkUploadedStructure(parsed)).toEqual([]);
    // No band, no track, no source needed; evidence missing is fine.
    expect(parsed.questionGroups[0].items[0].evidence).toEqual([]);
    expect(UploadedPassageSchema.safeParse({ ...passage, slug: "not-own" }).success).toBe(false);
    expect(UploadedPassageSchema.safeParse({ ...passage, questionGroups: [] }).success).toBe(false);
  });
});

describe("model calls (mock, no OpenRouter)", () => {
  it("reads the text, and for path 1 the questions too", async () => {
    const plain = await readUpload({ mimeType: "image/jpeg", base64: "AAAA" }, { withQuestions: false });
    expect(plain.paragraphs).toEqual(MOCK_READ.paragraphs);
    expect(plain.questions).toEqual([]);
    const own = await readUpload({ mimeType: "application/pdf", base64: "AAAA" }, { withQuestions: true });
    expect(own.questions).toEqual(MOCK_QUESTIONS);
  });

  it("keeps each readable question even when the model writes nulls, numbers or odd case", () => {
    const qs = readQuestions([
      { kind: "TFNG", prompt: "Pesticides affected food.", options: null, answer: "TRUE", maxWords: null, evidenceParagraph: null, evidenceQuote: null },
      { kind: "paragraph", prompt: "Nest boxes", answer: 2 },
      { kind: "essay", prompt: "Not a kind we keep", answer: "x" },
      "junk",
      { kind: "text", prompt: "How many boxes?", answer: "120", maxWords: 9 },
    ]);
    expect(qs.map((q) => [q.kind, q.answer, q.maxWords])).toEqual([
      ["tfng", "TRUE", 3],
      ["paragraph", "2", 3],
      ["text", "120", 5],
    ]);
    expect(readQuestions(undefined)).toEqual([]);
  });

  it("sends a PDF as a file part and a photo as an image part", () => {
    const pdf = readMessages({ mimeType: "application/pdf", base64: "QQ==" }, false)[1].content;
    const img = readMessages({ mimeType: "image/png", base64: "QQ==" }, false)[1].content;
    expect(JSON.stringify(pdf)).toContain('"type":"file"');
    expect(JSON.stringify(pdf)).toContain("data:application/pdf;base64,QQ==");
    expect(JSON.stringify(img)).toContain('"image_url"');
  });

  it("generates questions; a reply that does not parse gets one retry, then fails", async () => {
    const r = await generateUploadQuestions(MOCK_READ.title, labelParagraphs(MOCK_READ.paragraphs));
    expect(r.groups[0].items).toHaveLength(4);
    let calls = 0;
    const broken: UploadModels = {
      mock: true,
      visionModel: "v",
      contentModel: "c",
      chat: async () => {
        calls++;
        return { content: "not json", model: "c", usage: { promptTokens: 1, completionTokens: 1, cost: 0.001 } };
      },
    };
    await expect(generateUploadQuestions("T", labelParagraphs(["x"]), { models: broken })).rejects.toThrow(/unusable/);
    expect(calls).toBe(2);
  });
});
