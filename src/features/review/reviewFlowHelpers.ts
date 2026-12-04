import type {
  Card,
  ReviewModeId,
  VocabularyCardContent,
} from '../../domain/types';
import { containsKanji } from '../../domain/types';
import {
  GAP_ANSWER_JOIN,
  normalizeGapAnswers,
  splitGapAnswers,
} from '../../domain/grammarGaps';
import {
  joinSegmentReadings,
  segmentText,
  addWordReadingFallback,
} from '../../domain/readingsMap';
import { getPhraseReadingSegments } from '../../domain/vocabularyContent';
import { getConstructionReadingSegments } from '../../domain/grammarContent';
import {
  foldKatakanaToHiragana,
  hasNonHiraganaKana,
  isMissingDoubledN,
  stripAffixMarkers,
} from '../../lib/japanese/normalize';
import { convertArabicToKanjiNumerals } from '../../lib/japanese/numerals';
import { getPolitenessCounterparts } from '../../lib/japanese/politeness';

/** Marker used to blank out the target word in an example sentence. */
export const EXAMPLE_PLACEHOLDER = '___';

/**
 * Example sentences shown as clues when asking for the Japanese word: only
 * sentences that contain the blank placeholder, and never one that already
 * spells out the answer word.
 */
export function getClueExampleSentences(
  content: VocabularyCardContent,
): string[] {
  const answer = content.wordJa.trim();
  return content.exampleSentences
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.includes(EXAMPLE_PLACEHOLDER) && (!answer || !s.includes(answer)),
    );
}

/**
 * True when two answers are identical once whitespace and punctuation are
 * removed, but not byte-for-byte equal — e.g. a missing comma or full stop.
 */
export function differsOnlyByPunctuation(a: string, b: string): boolean {
  if (a === b) return false;
  const strip = (s: string) =>
    s.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu, '');
  const sa = strip(a);
  const sb = strip(b);
  return sa.length > 0 && sa === sb;
}

/**
 * Phrase→reading map used to add furigana to a vocab card's example
 * sentences: the card's own per-phrase readings, plus its whole-word
 * reading so the word itself is annotated where it appears in a sentence
 * without needing a duplicate entry in the map.
 */
export function getVocabExampleReadings(
  content: VocabularyCardContent,
): Record<string, string> {
  const readings = content.readings ?? {};
  if (!containsKanji(content.wordJa)) return { ...readings };
  return addWordReadingFallback(readings, content.wordJa, content.reading);
}

export const REVIEW_MODE_LABELS: Record<ReviewModeId, string> = {
  vocab_oral_en: '意味を言う',
  vocab_type_reading: '読み方を入力',
  vocab_type_word_from_clue: '日本語の単語を入力',
  grammar_type_construction: '解答を入力',
  grammar_type_reading: '解答の読み方を入力',
  grammar_oral_meaning: '解答の意味を言う',
};

/** Modes that test a hiragana reading — the IME conversion, non-hiragana
 * warning, and reading finalization on submit all apply to both. */
export function isReadingTypingMode(mode: ReviewModeId): boolean {
  return mode === 'vocab_type_reading' || mode === 'grammar_type_reading';
}

/**
 * hasNonHiraganaKana, but tolerant of the comma/、 separator a multi-segment
 * reading answer is joined with (each segment's own text is still checked).
 * A plain single-segment answer has no separator to split on, so this is
 * identical to hasNonHiraganaKana for the common case.
 */
export function hasNonHiraganaReadingAnswer(typed: string): boolean {
  return splitGapAnswers(typed).some((part) => hasNonHiraganaKana(part));
}

/**
 * Whether a typed reading answer should be flagged for containing kanji or
 * katakana instead of being graded. Not flagged when it matches the card's
 * reading anyway: a reading stored as katakana (コーヒー) grades as correct
 * whichever kana script it's typed in, and "readings are hiragana" would be
 * unhelpful advice about an answer that's already right.
 */
export function warnsNonHiraganaReading(
  card: Card,
  mode: ReviewModeId,
  typed: string,
): boolean {
  if (!isReadingTypingMode(mode) || !typed) return false;
  if (!hasNonHiraganaReadingAnswer(typed)) return false;
  return !answersMatch(mode, typed, getExpectedAnswer(card, mode));
}

/**
 * Whether a wrong reading-typing answer is wrong only because of a missed
 * doubled "n" before a vowel/や行 mora (see isMissingDoubledN), checked per
 * gap segment so one mistyped ん in a multi-segment answer is still caught
 * even though the other segments are correct. False if any differing
 * segment has some other, unrelated mistake — this flags the specific IME
 * slip, not "the answer is wrong for some reason".
 */
export function hasMissingDoubledN(typed: string, expected: string): boolean {
  const typedParts = splitGapAnswers(typed);
  const expectedParts = splitGapAnswers(expected);
  if (typedParts.length === 0 || typedParts.length !== expectedParts.length)
    return false;
  let anyMerged = false;
  for (let i = 0; i < typedParts.length; i++) {
    if (typedParts[i] === expectedParts[i]) continue;
    if (!isMissingDoubledN(typedParts[i], expectedParts[i])) return false;
    anyMerged = true;
  }
  return anyMerged;
}

/**
 * True when a "type the Japanese word/construction" answer is missing kanji
 * the correct answer requires — almost always means the reading was typed
 * instead of the word/construction itself, so it's flagged as a validation
 * error rather than graded. Checked per gap segment (positionally) so a
 * multi-gap construction answer is still caught even when only one gap's
 * kanji got replaced with its reading.
 */
export function answerMissingKanji(typed: string, expected: string): boolean {
  const typedParts = splitGapAnswers(typed);
  const expectedParts = splitGapAnswers(expected);
  if (typedParts.length !== expectedParts.length) return false;
  return expectedParts.some(
    (part, i) => containsKanji(part) && !containsKanji(typedParts[i]),
  );
}

/**
 * Ordered per-segment reading answers for a typed reading-quiz mode, joined
 * the same way multi-gap construction answers are (comma-separated) so the
 * existing lenient comma-vs-、 grading applies uniformly. A word/construction
 * with a single reading (the common case) comes back as one un-joined part.
 */
function getSegmentedReadingAnswer(
  segments: { reading?: string }[] | undefined,
): string {
  return (segments ?? [])
    .filter((s) => s.reading?.trim())
    .map((s) => s.reading!)
    .join(GAP_ANSWER_JOIN);
}

export function getReadingForConstruction(
  construction: string,
  readings: Record<string, string>,
): string | undefined {
  // Only when the map accounts for every kanji (e.g. a multi-cluster phrase
  // like 結論に至る with both 結論 and 至る mapped): surfacing whichever
  // cluster happens to match — "けつろん" for "結論に至る" — would be a wrong
  // reading for the phrase, not a partial one. A map that covers only part of
  // it is rendered cluster by cluster instead, via `furiganaSegments`.
  return joinSegmentReadings(segmentText(construction, readings));
}

/**
 * Whether the "Show answer" button belongs at the bottom of the question
 * (left) card instead of its usual spot on the answer (right) card: the oral
 * modes (answered aloud, with nothing to type) and a construction gap typed
 * inline in the question sentence itself both put all of the user's
 * interaction on the question side, so the button that advances past it
 * should live there too rather than across the layout on the answer side.
 */
export function showAnswerOnQuestionSide(
  card: Card,
  mode: ReviewModeId,
): boolean {
  if (mode === 'vocab_oral_en' || mode === 'grammar_oral_meaning') return true;
  if (mode === 'grammar_type_construction' && card.kind === 'grammar') {
    const gapMarker = card.content.gapMarker.trim();
    return (
      Boolean(gapMarker) && card.content.sentenceWithGap.includes(gapMarker)
    );
  }
  return false;
}

/** Modes where the typed answer is the Japanese word/construction itself —
 * the only place a card's flagged `confusedWith` words are worth checking,
 * since a reading or an English meaning isn't the kind of answer that gets
 * mixed up with a whole other word the way the word itself does. */
export function appliesConfusedWordCheck(mode: ReviewModeId): boolean {
  return (
    mode === 'vocab_type_word_from_clue' || mode === 'grammar_type_construction'
  );
}

export function requiresTyping(mode: ReviewModeId): boolean {
  return (
    mode === 'vocab_type_reading' ||
    mode === 'vocab_type_word_from_clue' ||
    mode === 'grammar_type_construction' ||
    mode === 'grammar_type_reading'
  );
}

export function getExpectedAnswer(card: Card, mode: ReviewModeId): string {
  if (mode === 'vocab_type_reading') {
    if (card.kind !== 'vocabulary') return '';
    if (card.content.reading?.trim()) return card.content.reading;
    return getSegmentedReadingAnswer(getPhraseReadingSegments(card.content));
  }
  if (mode === 'vocab_type_word_from_clue')
    return card.kind === 'vocabulary' ? card.content.wordJa : '';
  if (mode === 'grammar_type_construction')
    return card.kind === 'grammar' ? card.content.construction : '';
  if (mode === 'grammar_type_reading') {
    if (card.kind !== 'grammar') return '';
    if (card.content.constructionReading?.trim())
      return card.content.constructionReading;
    return getSegmentedReadingAnswer(
      getConstructionReadingSegments(card.content),
    );
  }
  return '';
}

/**
 * Extra answers the card accepts for `mode`: its own `alternateAnswers` —
 * only for the modes that type the word/construction itself, where kana vs
 * kanji spellings of the same answer come up — plus the plain/polite
 * counterpart of each accepted answer (食べます for 食べる, and vice versa;
 * see `getPolitenessAlternates`). Blank entries are dropped.
 */
export function getAlternateAnswersFor(
  card: Card,
  mode: ReviewModeId,
): string[] {
  const own = acceptsAlternateAnswers(mode)
    ? (card.content.alternateAnswers ?? []).map((s) => s.trim()).filter(Boolean)
    : [];
  const expected = getExpectedAnswer(card, mode);
  const accepted = [expected, ...splitAlternates(expected), ...own];
  const polite = getPolitenessAlternates(card, mode, accepted).filter(
    (s) => !accepted.includes(s),
  );
  return [...own, ...new Set(polite)];
}

/** Text after a gap that ends the sentence, so either politeness level
 * fits there: closing punctuation, optionally after a sentence-final
 * particle (行く？ / 行きますか？ / 行くよ。). */
const SENTENCE_END_AFTER_GAP =
  /^\s*(?:か|よ|ね|よね)?\s*(?:[。．.！!？?」』）)…]|$)/;

/**
 * Plain/polite counterparts of `answers` that also count as correct. Only
 * the final part of a multi-part answer is swapped — that's where the
 * conjugation is. On a fill-in-the-gap card the swap only applies when the
 * last gap ends the sentence: mid-sentence the form is usually fixed by the
 * grammar (行くと思います, never 行きますと思います), so it's left exact.
 */
function getPolitenessAlternates(
  card: Card,
  mode: ReviewModeId,
  answers: string[],
): string[] {
  if (!requiresTyping(mode)) return [];
  if (card.kind === 'grammar') {
    const marker = card.content.gapMarker.trim();
    const sentence = card.content.sentenceWithGap;
    const lastGap = marker ? sentence.lastIndexOf(marker) : -1;
    if (lastGap < 0) return [];
    const after = sentence.slice(lastGap + marker.length);
    if (!SENTENCE_END_AFTER_GAP.test(after)) return [];
  }
  return answers.flatMap((answer) => {
    if (!comparesByGap(mode)) return getPolitenessCounterparts(answer);
    const parts = splitGapAnswers(answer);
    const last = parts.pop();
    if (last === undefined) return [];
    return getPolitenessCounterparts(last).map((swapped) =>
      [...parts, swapped].join(GAP_ANSWER_JOIN),
    );
  });
}

/** Modes where a typed answer can be added to the card's `alternateAnswers`. */
export function acceptsAlternateAnswers(mode: ReviewModeId): boolean {
  return (
    mode === 'vocab_type_word_from_clue' || mode === 'grammar_type_construction'
  );
}

/**
 * A card author can write two acceptable answers separated by "/" (e.g.
 * "たべる/たべます") to accept either. Empty when there's one or fewer
 * non-empty parts — a lone "/" with nothing on one side is left as literal
 * text rather than treated as a broken alternate list.
 */
function splitAlternates(expected: string): string[] {
  const parts = expected
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 1 ? parts : [];
}

/** Modes whose answers compare gap by gap (see `normalizeGapAnswers`). */
function comparesByGap(mode: ReviewModeId): boolean {
  return (
    mode === 'grammar_type_construction' ||
    mode === 'vocab_type_reading' ||
    mode === 'grammar_type_reading'
  );
}

function candidateMatches(
  mode: ReviewModeId,
  typed: string,
  candidate: string,
): boolean {
  const fold = (s: string) =>
    foldKatakanaToHiragana(convertArabicToKanjiNumerals(stripAffixMarkers(s)));
  if (comparesByGap(mode)) {
    return (
      fold(normalizeGapAnswers(typed)) === fold(normalizeGapAnswers(candidate))
    );
  }
  return fold(typed) === fold(candidate);
}

/**
 * Whether `typed` matches `expected` for grading purposes. Hiragana and
 * katakana compare as the same script, so a word or reading stored in one
 * and typed in the other (コーヒー vs こーひー) grades as correct — the
 * revealed answer still shows the card's own spelling, and the 正解/不正解
 * controls are still there to mark the script itself wrong. Arabic numerals
 * compare equal to the kanji for the whole number (1時 = 一時, 11 = 十一 but
 * not 一一). Fill-in-the-gap
 * cards with multiple gaps compare each comma-separated answer positionally,
 * so "," vs "、" and incidental spacing around the separator don't cause a
 * correct answer to be treated as wrong. When `expected` lists multiple
 * "/"-separated alternates, matching any one of them counts as correct — the
 * literal, un-split `expected` is always tried too, so a field whose "/" is
 * ordinary text (not an alternate list, e.g. a literal "1/2") still matches
 * itself exactly. `alternates` (the card's `alternateAnswers`, see
 * `getAlternateAnswersFor`) are accepted the same way.
 */
export function answersMatch(
  mode: ReviewModeId,
  typed: string,
  expected: string,
  alternates: string[] = [],
): boolean {
  const candidates = [expected, ...splitAlternates(expected), ...alternates];
  return candidates.some((candidate) =>
    candidateMatches(mode, typed, candidate),
  );
}

/**
 * Whether `typed` matches `candidate` only because numerals were folded
 * (1回 typed for 一回) — i.e. the two differ once kana script and gap
 * formatting are ignored, but match once Arabic numerals are also folded.
 */
function matchesAsNumeralVariant(
  mode: ReviewModeId,
  typed: string,
  candidate: string,
): boolean {
  const format = (s: string) =>
    foldKatakanaToHiragana(
      stripAffixMarkers(comparesByGap(mode) ? normalizeGapAnswers(s) : s),
    );
  return (
    format(typed) !== format(candidate) &&
    candidateMatches(mode, typed, candidate)
  );
}

/**
 * The answer to display once judged correct: when `expected` lists "/"
 * alternates and `typed` matches one of them specifically, show just that
 * alternate rather than the raw "A/B" — otherwise a reading/furigana meant
 * for one alternate would be shown stacked over both. When the match only
 * holds because of numeral folding (1回 typed for 一回), show what was typed
 * instead — the learner's own accepted variant, not a different spelling of
 * it. (A kana-script-only match still shows the card's own spelling, so the
 * 正解/不正解 controls can still mark the script itself wrong.) Falls back
 * to the full `expected` text when nothing was typed yet (nothing revealed
 * as "correct") or the literal un-split field is what actually matched.
 * An answer accepted only via the card's own `alternateAnswers` (たべる for
 * 食べる) also shows the full `expected` — those are other spellings of the
 * same answer, so the card's main spelling is the one worth seeing.
 *
 * Given the `card`, an answer accepted as the other politeness level (食べます
 * for a card stored as 食べる, or vice versa) shows that form, in the card's
 * own spelling — the learner answered in that form, so that's what the
 * revealed answer should read as, not the card's stored form. When only a
 * politeness swap of one of the card's own `alternateAnswers` matched
 * (たべます, via the alternate たべる), the typed answer is shown as is.
 */
export function getDisplayedCorrectAnswer(
  mode: ReviewModeId,
  typed: string,
  expected: string,
  card?: Card,
): string {
  const alternates = splitAlternates(expected);
  const matched =
    alternates.find((alt) => candidateMatches(mode, typed, alt)) ??
    (candidateMatches(mode, typed, expected) ? expected : undefined);
  if (matched !== undefined) {
    return matchesAsNumeralVariant(mode, typed, matched)
      ? typed.trim()
      : matched;
  }
  if (!card || !typed.trim()) return expected;
  const swapped = getPolitenessAlternates(card, mode, [
    expected,
    ...alternates,
  ]).find((form) => candidateMatches(mode, typed, form));
  if (swapped !== undefined) {
    return matchesAsNumeralVariant(mode, typed, swapped)
      ? typed.trim()
      : swapped;
  }
  const own = acceptsAlternateAnswers(mode)
    ? (card.content.alternateAnswers ?? []).map((s) => s.trim()).filter(Boolean)
    : [];
  if (own.some((alt) => candidateMatches(mode, typed, alt))) return expected;
  const viaOwnSwap = getPolitenessAlternates(card, mode, own).some((form) =>
    candidateMatches(mode, typed, form),
  );
  return viaOwnSwap ? typed.trim() : expected;
}

/**
 * The whole-word `reading` to show over `displayed` (see
 * `getDisplayedCorrectAnswer`). When the shown answer's kana ending differs
 * from the reading's because it's the other politeness level — 食べます shown
 * for a card whose reading is たべる — the reading's own plain/polite
 * counterpart with that ending is used instead. Anything else (no kana
 * ending, or no counterpart that fits) keeps `reading` as it is.
 */
export function getReadingForDisplayedAnswer(
  reading: string | undefined,
  displayed: string,
): string | undefined {
  const r = reading?.trim();
  if (!r) return reading;
  const ending = foldKatakanaToHiragana(
    displayed
      .trim()
      .match(/[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u)?.[0] ?? '',
  );
  if (!ending || !containsKanji(displayed)) return reading;
  if (foldKatakanaToHiragana(r).endsWith(ending)) return reading;
  return (
    getPolitenessCounterparts(r).find((c) =>
      foldKatakanaToHiragana(c).endsWith(ending),
    ) ?? reading
  );
}
