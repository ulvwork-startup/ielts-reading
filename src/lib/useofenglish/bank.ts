import raw from "../../content/useofenglish/vocabulary.json";
import { vocabularyBank, type VocabularyBank } from "./schema";

/** The vocabulary bank, validated once on first use. Hand-written for now; see CLAUDE.md in this folder. */
let cached: VocabularyBank | null = null;
export function vocabBank(): VocabularyBank {
  return (cached ??= vocabularyBank.parse(raw));
}
