/** Deck groups cards with a display name. */
export type Deck = {
  id: string;
  name: string;
  updatedAt: number;
};

import {
  containsKanji,
  hasVocabularyEnglishDefinition,
  hasVocabularyImage,
  hasVocabularyPronunciation,
} from './vocabularyContent';
import {
  hasConstructionReading,
  hasInlineGap,
  isSingleSided,
} from './grammarContent';

export { containsKanji };

/** Media blob stored locally (and synced via Storage later). */
export type MediaRef = {
  id: string;
  mimeType: string;
};

export type VocabularyCardContent = {
  wordJa: string;
  /** Hiragana reading — only for words with kanji (pronunciation study). */
  reading?: string;
  /**
   * Ordered word/cluster → reading pairs for a phrase word made of several
   * kanji clusters (e.g. 結論に至る = 結論/けつろん + 至る/いたる), each
   * tested separately. Used instead of `reading` when set with 2+ entries.
   */
  readingParts?: Record<string, string>;
  /**
   * Kanji phrases → hiragana readings shown as furigana (the headline word
   * and example sentences). Authored in the same combined "Readings" field
   * as `reading`/`readingParts` (narrowed to just the kanji, leaving
   * okurigana un-annotated, e.g. 至る=いたる → 至=いた) but stored
   * independently of them.
   */
  readings?: Record<string, string>;
  definitionsEn: string[];
  images: string[];
  exampleSentences: string[];
  /**
   * Other Japanese words the author habitually mixes this one up with (e.g.
   * 痩せる flagged on the 細い card). Checked against a typed "word" answer
   * before grading — a match blocks the reveal for an inline retry instead
   * of being marked wrong, since it's a mix-up, not evidence this card's
   * answer wasn't recalled.
   */
  confusedWith?: string[];
  /**
   * Other spellings also graded as correct when typing the word — e.g. the
   * kana form of a word stored in kanji (たべる for 食べる), or vice versa.
   * `wordJa` stays the answer shown on reveal.
   */
  alternateAnswers?: string[];
};

export type GrammarCardContent = {
  /** Japanese sentence with a gap, e.g. "私は___です" */
  sentenceWithGap: string;
  /** Marker substring that indicates the gap (default "___") */
  gapMarker: string;
  construction: string;
  /**
   * Reading tested for the construction — independent of its literal text,
   * so a conjugated construction (e.g. 芳しく) can test its dictionary
   * form's reading (芳しい＝かんばしい) instead of the conjugated one.
   */
  constructionReading?: string;
  /**
   * Ordered word/cluster → reading pairs when the construction is several
   * words/clusters tested separately (e.g. two gap-fillers, or a
   * multi-cluster phrase). Used instead of `constructionReading` when set
   * with 2+ entries.
   */
  constructionReadingParts?: Record<string, string>;
  translationEn: string;
  /** Kanji phrases → hiragana readings shown as furigana in the sentence. */
  readings: Record<string, string>;
  images: string[];
  /**
   * True when the gap tests correct grammatical form (conjugation,
   * particle, etc.) rather than word choice (contrast 霧が消えた, where the
   * interesting thing is that Japanese uses "disappear" rather than "lift"
   * for fog clearing) — reviewed one-sided, with only the fill-in-the-gap
   * mode (no separate reading or meaning drill).
   */
  singleSided?: boolean;
  /** Other Japanese constructions the author habitually mixes this one up
   * with — see `VocabularyCardContent.confusedWith`. */
  confusedWith?: string[];
  /** Other spellings also graded as correct when typing the construction —
   * see `VocabularyCardContent.alternateAnswers`. */
  alternateAnswers?: string[];
};

export type Card =
  | {
      id: string;
      deckId: string;
      kind: 'vocabulary';
      content: VocabularyCardContent;
      updatedAt: number;
      /** See `notDuplicateOf` on the grammar branch. */
      notDuplicateOf?: string[];
      /** Reserved for future metadata (SRS summary, flags, etc.) */
      meta?: Record<string, unknown>;
    }
  | {
      id: string;
      deckId: string;
      kind: 'grammar';
      content: GrammarCardContent;
      updatedAt: number;
      /**
       * IDs of cards the duplicate finder flagged that the user has checked
       * and confirmed are *not* duplicates of this one, so they stop being
       * reported. Written symmetrically to both cards (see
       * `markCardsNotDuplicates`), so either side of the pair staying behind
       * after a sync still suppresses the pair.
       */
      notDuplicateOf?: string[];
      meta?: Record<string, unknown>;
    };

/** One FSRS schedule per card × review mode so intervals do not mix. */
export const REVIEW_MODES = [
  'vocab_oral_en',
  'vocab_type_reading',
  'vocab_type_word_from_clue',
  'grammar_type_construction',
  'grammar_type_reading',
  'grammar_oral_meaning',
] as const;

export type ReviewModeId = (typeof REVIEW_MODES)[number];

/** User-facing label for a card's kind — the internal "grammar" kind is shown as "穴埋めカード" (fill-in-the-gap card). */
export const CARD_KIND_LABELS: Record<Card['kind'], string> = {
  vocabulary: '単語カード',
  grammar: '穴埋めカード',
};

export function getReviewModesForCard(card: Card): ReviewModeId[] {
  if (card.kind === 'vocabulary') {
    const c = card.content;
    const modes: ReviewModeId[] = [];
    if (hasVocabularyEnglishDefinition(c)) modes.push('vocab_oral_en');
    if (hasVocabularyPronunciation(c)) modes.push('vocab_type_reading');
    if (hasVocabularyEnglishDefinition(c) || hasVocabularyImage(c)) {
      modes.push('vocab_type_word_from_clue');
    }
    return modes;
  }
  if (!hasInlineGap(card.content)) return [];
  const modes: ReviewModeId[] = ['grammar_type_construction'];
  if (isSingleSided(card.content)) return modes;
  if (hasConstructionReading(card.content)) {
    modes.push('grammar_type_reading');
  }
  if (card.content.translationEn.trim()) modes.push('grammar_oral_meaning');
  return modes;
}
