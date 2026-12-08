import type { Paragraph } from "../content/schema";

/** Paragraph labels A, B, C... in order (an uploaded passage has at most 26 paragraphs). */
export function labelParagraphs(texts: string[]): Paragraph[] {
  return texts.map((text, i) => ({ label: String.fromCharCode(65 + i), text }));
}

/**
 * Splits text typed in one box into paragraphs: a blank line starts a new paragraph. Lines inside a paragraph are
 * joined with a space (a photo's line breaks are not paragraph breaks). Nothing else is changed.
 */
export function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) =>
      p
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .join(" "),
    )
    .filter((p) => p !== "");
}

/** The inverse of splitParagraphs, for the editing box. */
export function joinParagraphs(paragraphs: string[]): string {
  return paragraphs.join("\n\n");
}
