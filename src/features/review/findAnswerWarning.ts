import type { Card, ReviewModeId } from '../../domain/types';
import { hasLatinScript } from '../../lib/japanese/normalize';
import { matchesConfusedWord } from '../../lib/japanese/confusedWords';
import {
  answerMissingKanji,
  answersMatch,
  appliesConfusedWordCheck,
  getAlternateAnswersFor,
  getExpectedAnswer,
  hasMissingDoubledN,
  isReadingTypingMode,
  warnsNonHiraganaReading,
} from './reviewFlowHelpers';

/** Why a typed answer can't be submitted yet. These are validation errors,
 *  not graded mistakes. */
export type AnswerWarning =
  | { kind: 'latin' }
  | { kind: 'confused'; word: string }
  | { kind: 'kanji' }
  | { kind: 'reading' }
  | { kind: 'doubledN' };

function expectsJapaneseWord(modeId: ReviewModeId): boolean {
  return (
    modeId === 'vocab_type_word_from_clue' ||
    modeId === 'grammar_type_construction'
  );
}

export function findAnswerWarning(
  card: Card,
  modeId: ReviewModeId,
  typed: string,
): AnswerWarning | null {
  const expected = getExpectedAnswer(card, modeId);
  // An answer the card already accepts is never a validation error. In
  // particular a kana spelling listed in its `alternateAnswers` (or a "/"
  // alternate) mustn't be blocked by the needs-kanji check below.
  if (
    typed.trim() &&
    answersMatch(modeId, typed, expected, getAlternateAnswersFor(card, modeId))
  ) {
    return null;
  }
  if (
    expectsJapaneseWord(modeId) &&
    hasLatinScript(typed) &&
    !hasLatinScript(expected)
  ) {
    return { kind: 'latin' };
  }
  if (appliesConfusedWordCheck(modeId) && typed.trim()) {
    const word = matchesConfusedWord(card, typed);
    if (word) return { kind: 'confused', word };
  }
  if (
    expectsJapaneseWord(modeId) &&
    typed.trim() &&
    answerMissingKanji(typed, expected)
  ) {
    return { kind: 'kanji' };
  }
  if (warnsNonHiraganaReading(card, modeId, typed)) {
    return { kind: 'reading' };
  }
  if (
    isReadingTypingMode(modeId) &&
    typed &&
    hasMissingDoubledN(typed, expected)
  ) {
    return { kind: 'doubledN' };
  }
  return null;
}
