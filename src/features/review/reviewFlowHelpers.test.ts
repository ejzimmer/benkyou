import { describe, expect, it } from 'vitest';
import {
  alternateAnswersFor,
  answerMissingKanji,
  answersMatch,
  appliesConfusedWordCheck,
  displayedCorrectAnswer,
  readingForDisplayedAnswer,
  expectedAnswer,
  hasMissingDoubledN,
  hasNonHiraganaReadingAnswer,
  isReadingTypingMode,
  readingForConstruction,
  requiresTyping,
  vocabExampleReadings,
  warnsNonHiraganaReading,
} from './reviewFlowHelpers';
import type { Card } from '../../domain/types';

const vocabCard = (): Extract<Card, { kind: 'vocabulary' }> => ({
  id: '1',
  deckId: 'd',
  kind: 'vocabulary',
  updatedAt: 1,
  content: {
    wordJa: '猫',
    reading: 'ねこ',
    definitionsEn: ['cat'],
    images: [],
    exampleSentences: [],
  },
});

describe('reviewFlowHelpers', () => {
  it('requiresTyping matches typed modes only', () => {
    expect(requiresTyping('vocab_oral_en')).toBe(false);
    expect(requiresTyping('vocab_type_reading')).toBe(true);
  });

  it('appliesConfusedWordCheck matches only word/construction typing modes', () => {
    expect(appliesConfusedWordCheck('vocab_type_word_from_clue')).toBe(true);
    expect(appliesConfusedWordCheck('grammar_type_construction')).toBe(true);
    expect(appliesConfusedWordCheck('vocab_type_reading')).toBe(false);
    expect(appliesConfusedWordCheck('vocab_oral_en')).toBe(false);
    expect(appliesConfusedWordCheck('grammar_type_reading')).toBe(false);
    expect(appliesConfusedWordCheck('grammar_oral_meaning')).toBe(false);
  });

  it('expectedAnswer returns primary strings', () => {
    const c = vocabCard();
    expect(expectedAnswer(c, 'vocab_type_reading')).toBe('ねこ');
    expect(expectedAnswer(c, 'vocab_type_word_from_clue')).toBe('猫');
  });

  it('vocabExampleReadings includes the per-phrase map plus the whole-word reading', () => {
    const c = vocabCard().content;
    expect(
      vocabExampleReadings({ ...c, readings: { 大好き: 'だいすき' } }),
    ).toEqual({ 大好き: 'だいすき', 猫: 'ねこ' });
  });

  it('vocabExampleReadings does not override an explicit map entry for the word', () => {
    const c = vocabCard().content;
    expect(vocabExampleReadings({ ...c, readings: { 猫: 'みょう' } })).toEqual({
      猫: 'みょう',
    });
  });

  it('vocabExampleReadings omits the word reading for kana-only words', () => {
    expect(
      vocabExampleReadings({
        wordJa: 'ねこ',
        reading: 'ねこ',
        definitionsEn: [],
        images: [],
        exampleSentences: [],
      }),
    ).toEqual({});
  });

  it("expectedAnswer joins a phrase word's per-segment readings for vocab_type_reading", () => {
    const c: Card = {
      id: '1',
      deckId: 'd',
      kind: 'vocabulary',
      updatedAt: 1,
      content: {
        wordJa: '結論に至る',
        readingParts: { 結論: 'けつろん', 至る: 'いたる' },
        definitionsEn: [],
        images: [],
        exampleSentences: [],
      },
    };
    expect(expectedAnswer(c, 'vocab_type_reading')).toBe('けつろん, いたる');
  });

  it("expectedAnswer joins a construction's per-segment readings for grammar_type_reading", () => {
    const c: Card = {
      id: '1',
      deckId: 'd',
      kind: 'grammar',
      updatedAt: 1,
      content: {
        sentenceWithGap: '___',
        gapMarker: '___',
        construction: '結論に至る',
        translationEn: '',
        constructionReadingParts: { 結論: 'けつろん', 至る: 'いたる' },
        readings: {},
        images: [],
      },
    };
    expect(expectedAnswer(c, 'grammar_type_reading')).toBe('けつろん, いたる');
  });

  it('expectedAnswer uses constructionReading directly for grammar_type_reading when set', () => {
    const c: Card = {
      id: '1',
      deckId: 'd',
      kind: 'grammar',
      updatedAt: 1,
      content: {
        sentenceWithGap: '___',
        gapMarker: '___',
        construction: '芳しく',
        constructionReading: 'かんばしい',
        translationEn: '',
        readings: {},
        images: [],
      },
    };
    expect(expectedAnswer(c, 'grammar_type_reading')).toBe('かんばしい');
  });

  it('answersMatch is lenient about the separator between phrase-reading segments', () => {
    expect(
      answersMatch(
        'vocab_type_reading',
        'けつろん、いたる',
        'けつろん, いたる',
      ),
    ).toBe(true);
    expect(answersMatch('vocab_type_reading', 'けつろん', 'けつろんに')).toBe(
      false,
    );
  });

  it('answersMatch ignores the 〜 affix marker and tilde variants', () => {
    expect(answersMatch('vocab_type_word_from_clue', '旧', '旧〜')).toBe(true);
    expect(answersMatch('vocab_type_word_from_clue', '旧~', '旧〜')).toBe(true);
    expect(answersMatch('vocab_type_word_from_clue', '旧～', '旧〜')).toBe(
      true,
    );
    expect(answersMatch('vocab_type_word_from_clue', '的', '〜的')).toBe(true);
    expect(answersMatch('vocab_type_reading', 'きゅう', 'きゅう〜')).toBe(true);
    expect(
      answersMatch('grammar_type_construction', 'たり、たり', '〜たり、〜たり'),
    ).toBe(true);
    // Only the marker is forgiven — a different word is still wrong.
    expect(answersMatch('vocab_type_word_from_clue', '新', '旧〜')).toBe(false);
  });

  it("displayedCorrectAnswer keeps the card's 〜 when only the marker was left off", () => {
    expect(
      displayedCorrectAnswer('vocab_type_word_from_clue', '旧', '旧〜'),
    ).toBe('旧〜');
  });

  it('answersMatch treats hiragana and katakana as the same script', () => {
    expect(answersMatch('vocab_type_reading', 'こーひー', 'コーヒー')).toBe(
      true,
    );
    expect(
      answersMatch('vocab_type_word_from_clue', 'コーヒー', 'こーひー'),
    ).toBe(true);
    expect(
      answersMatch('vocab_type_word_from_clue', 'ラーメン', 'ラーメン'),
    ).toBe(true);
    expect(
      answersMatch('grammar_type_construction', 'サッカー', 'さっかー'),
    ).toBe(true);
    // Only the script is forgiven — a different word is still wrong.
    expect(
      answersMatch('vocab_type_word_from_clue', 'コーラ', 'コーヒー'),
    ).toBe(false);
  });

  it('answersMatch treats Arabic numerals as the kanji for the whole number', () => {
    expect(answersMatch('vocab_type_word_from_clue', '一時', '1時')).toBe(true);
    expect(answersMatch('vocab_type_word_from_clue', '1時', '一時')).toBe(true);
    expect(answersMatch('vocab_type_word_from_clue', '十一', '11')).toBe(true);
    expect(answersMatch('vocab_type_word_from_clue', '11', '十一')).toBe(true);
    expect(answersMatch('vocab_type_word_from_clue', '一一', '11')).toBe(false);
    expect(answersMatch('vocab_type_word_from_clue', '11', '一一')).toBe(false);
    expect(
      answersMatch('grammar_type_construction', '三時、五分', '3時, 5分'),
    ).toBe(true);
  });

  it('answersMatch folds kana within a multi-part answer and across /-alternates', () => {
    expect(
      answersMatch(
        'vocab_type_reading',
        'けつろん、コーヒー',
        'けつろん, こーひー',
      ),
    ).toBe(true);
    expect(
      answersMatch('vocab_type_word_from_clue', 'こーひー', 'お茶/コーヒー'),
    ).toBe(true);
  });

  it('hasNonHiraganaReadingAnswer tolerates the segment separator between valid hiragana parts', () => {
    expect(hasNonHiraganaReadingAnswer('けつろん, いたる')).toBe(false);
    expect(hasNonHiraganaReadingAnswer('けつろん、いたる')).toBe(false);
    expect(hasNonHiraganaReadingAnswer('けつろん')).toBe(false);
  });

  it('warnsNonHiraganaReading flags kanji/katakana, except when it is the answer', () => {
    const c = vocabCard();
    expect(warnsNonHiraganaReading(c, 'vocab_type_reading', '猫')).toBe(true);
    expect(warnsNonHiraganaReading(c, 'vocab_type_reading', 'ネコ')).toBe(
      false,
    );
    expect(warnsNonHiraganaReading(c, 'vocab_type_reading', 'ねこ')).toBe(
      false,
    );
    expect(warnsNonHiraganaReading(c, 'vocab_type_reading', '')).toBe(false);
    // Only reading modes have a hiragana-only expectation to warn about.
    expect(warnsNonHiraganaReading(c, 'vocab_type_word_from_clue', '猫')).toBe(
      false,
    );

    const katakanaReading = vocabCard();
    katakanaReading.content.reading = 'コーヒー';
    expect(
      warnsNonHiraganaReading(
        katakanaReading,
        'vocab_type_reading',
        'コーヒー',
      ),
    ).toBe(false);
    expect(
      warnsNonHiraganaReading(katakanaReading, 'vocab_type_reading', 'コーラ'),
    ).toBe(true);
  });

  it('hasNonHiraganaReadingAnswer still catches kanji/katakana within a segment', () => {
    expect(hasNonHiraganaReadingAnswer('結論, いたる')).toBe(true);
    expect(hasNonHiraganaReadingAnswer('ケツロン')).toBe(true);
  });

  it('answerMissingKanji flags a kana-only answer when the expected word has kanji', () => {
    expect(answerMissingKanji('ねこ', '猫')).toBe(true);
    expect(answerMissingKanji('猫', '猫')).toBe(false);
  });

  it('answerMissingKanji does not flag kana-only words', () => {
    expect(answerMissingKanji('ねこ', 'ねこ')).toBe(false);
  });

  it('answerMissingKanji flags a multi-gap construction answer with a kana-only gap', () => {
    expect(answerMissingKanji('そのけつろん、至る', 'その結論、至る')).toBe(
      true,
    );
    expect(answerMissingKanji('その結論、至る', 'その結論、至る')).toBe(false);
  });

  it('answerMissingKanji does not flag when gap counts differ', () => {
    expect(answerMissingKanji('けつろん', '結論、至る')).toBe(false);
  });

  it('hasMissingDoubledN flags a single-segment reading missing a doubled n', () => {
    expect(hasMissingDoubledN('うねいしゃ', 'うんえいしゃ')).toBe(true);
  });

  it('hasMissingDoubledN flags just the affected segment in a multi-gap answer', () => {
    expect(hasMissingDoubledN('けつろん, さない', 'けつろん, さんあい')).toBe(
      true,
    );
  });

  it('hasMissingDoubledN does not flag an already-correct answer', () => {
    expect(hasMissingDoubledN('うんえいしゃ', 'うんえいしゃ')).toBe(false);
  });

  it('hasMissingDoubledN does not flag a wrong answer with an unrelated mistake', () => {
    expect(hasMissingDoubledN('ねこ', 'いぬ')).toBe(false);
  });

  it('hasMissingDoubledN does not flag when segment counts differ', () => {
    expect(hasMissingDoubledN('さない', 'けつろん, さんあい')).toBe(false);
  });

  it('hasMissingDoubledN requires every differing segment to be explained by the n slip', () => {
    // First segment has an unrelated typo, second is the n slip — not a pure case.
    expect(hasMissingDoubledN('ねほん, さない', 'にほん, さんあい')).toBe(
      false,
    );
  });

  it('readingForConstruction joins the map when it covers every kanji', () => {
    expect(
      readingForConstruction('結論に至る', {
        結論: 'けつろん',
        至る: 'いたる',
      }),
    ).toBe('けつろんにいたる');
  });

  it('readingForConstruction gives no whole-phrase reading from a partial map', () => {
    // "けつろん" is not the reading of 結論に至る — the phrase is annotated
    // cluster by cluster instead.
    expect(
      readingForConstruction('結論に至る', { 結論: 'けつろん' }),
    ).toBeUndefined();
    expect(readingForConstruction('結論に至る', {})).toBeUndefined();
  });

  it('requiresTyping and isReadingTypingMode cover grammar_type_reading', () => {
    expect(requiresTyping('grammar_type_reading')).toBe(true);
    expect(isReadingTypingMode('grammar_type_reading')).toBe(true);
    expect(isReadingTypingMode('vocab_type_reading')).toBe(true);
    expect(isReadingTypingMode('grammar_type_construction')).toBe(false);
  });

  it('displayedCorrectAnswer shows the typed answer for a numeral variant', () => {
    expect(
      displayedCorrectAnswer('vocab_type_word_from_clue', '1回', '一回'),
    ).toBe('1回');
    expect(
      displayedCorrectAnswer('vocab_type_word_from_clue', '1回', '一度/一回'),
    ).toBe('1回');
    // Exact, kana-script-only and wrong answers keep the card's spelling.
    expect(
      displayedCorrectAnswer('vocab_type_word_from_clue', '一回', '一回'),
    ).toBe('一回');
    expect(
      displayedCorrectAnswer('vocab_type_reading', 'こーひー', 'コーヒー'),
    ).toBe('コーヒー');
    expect(
      displayedCorrectAnswer('vocab_type_word_from_clue', '2回', '一回'),
    ).toBe('一回');
    expect(
      displayedCorrectAnswer('grammar_type_construction', 'は、が', 'は, が'),
    ).toBe('は, が');
  });
});

describe('alternate accepted answers', () => {
  it("accepts any of the card's alternate answers in the word modes only", () => {
    const card = vocabCard();
    card.content.alternateAnswers = ['ねこ', ' '];
    expect(alternateAnswersFor(card, 'vocab_type_word_from_clue')).toEqual([
      'ねこ',
    ]);
    expect(alternateAnswersFor(card, 'vocab_type_reading')).toEqual([]);
    expect(
      answersMatch('vocab_type_word_from_clue', 'ねこ', '猫', ['ねこ']),
    ).toBe(true);
    expect(answersMatch('vocab_type_word_from_clue', 'ねこ', '猫')).toBe(false);
  });

  it("still shows the card's own spelling when an alternate matched", () => {
    expect(
      displayedCorrectAnswer('vocab_type_word_from_clue', 'ねこ', '猫'),
    ).toBe('猫');
  });
});

describe('plain and polite forms', () => {
  const grammarCard = (
    sentenceWithGap: string,
    construction: string,
  ): Extract<Card, { kind: 'grammar' }> => ({
    id: 'g',
    deckId: 'd',
    kind: 'grammar',
    updatedAt: 1,
    content: {
      sentenceWithGap,
      gapMarker: '___',
      construction,
      translationEn: '',
      readings: {},
      images: [],
    },
  });

  const accepts = (
    card: Card,
    mode: Parameters<typeof answersMatch>[0],
    typed: string,
  ) =>
    answersMatch(
      mode,
      typed,
      expectedAnswer(card, mode),
      alternateAnswersFor(card, mode),
    );

  it('accepts the polite form of a plain word, and the reverse', () => {
    const card = vocabCard();
    card.content.wordJa = '食べる';
    card.content.reading = 'たべる';
    expect(accepts(card, 'vocab_type_word_from_clue', '食べます')).toBe(true);
    expect(accepts(card, 'vocab_type_reading', 'たべます')).toBe(true);
    card.content.wordJa = '食べます';
    expect(accepts(card, 'vocab_type_word_from_clue', '食べる')).toBe(true);
    expect(accepts(card, 'vocab_type_word_from_clue', '飲む')).toBe(false);
  });

  it("also swaps the card's own alternate answers", () => {
    const card = vocabCard();
    card.content.wordJa = '食べる';
    card.content.alternateAnswers = ['たべる'];
    expect(accepts(card, 'vocab_type_word_from_clue', 'たべます')).toBe(true);
  });

  it('accepts either form only in a gap that ends the sentence', () => {
    expect(
      accepts(
        grammarCard('昨日映画を___。', '見た'),
        'grammar_type_construction',
        '見ました',
      ),
    ).toBe(true);
    expect(
      accepts(
        grammarCard('明日___か？', '行きます'),
        'grammar_type_construction',
        '行く',
      ),
    ).toBe(true);
    expect(
      accepts(
        grammarCard('彼は___と思います。', '来る'),
        'grammar_type_construction',
        '来ます',
      ),
    ).toBe(false);
  });

  it('swaps only the last gap of a multi-gap answer', () => {
    const card = grammarCard('___は___。', '猫, 食べる');
    expect(accepts(card, 'grammar_type_construction', '猫、食べます')).toBe(
      true,
    );
  });
  const shown = (
    card: Card,
    mode: Parameters<typeof answersMatch>[0],
    typed: string,
  ) => displayedCorrectAnswer(mode, typed, expectedAnswer(card, mode), card);

  it("shows the form the learner typed, not the card's stored form", () => {
    const card = vocabCard();
    card.content.wordJa = '食べる';
    card.content.reading = 'たべる';
    expect(shown(card, 'vocab_type_word_from_clue', '食べます')).toBe(
      '食べます',
    );
    expect(shown(card, 'vocab_type_reading', 'たべます')).toBe('たべます');
    expect(shown(card, 'vocab_type_word_from_clue', '食べる')).toBe('食べる');
    card.content.wordJa = '食べます';
    expect(shown(card, 'vocab_type_word_from_clue', '食べる')).toBe('食べる');
    // A wrong answer still reveals the card's own form.
    expect(shown(card, 'vocab_type_word_from_clue', '飲む')).toBe('食べます');
    expect(
      shown(
        grammarCard('昨日映画を___。', '見た'),
        'grammar_type_construction',
        '見ました',
      ),
    ).toBe('見ました');
    expect(
      shown(
        grammarCard('___は___。', '猫, 食べる'),
        'grammar_type_construction',
        '猫、食べます',
      ),
    ).toBe('猫, 食べます');
  });

  it('shows the typed form when it matched via a swapped alternate', () => {
    const card = vocabCard();
    card.content.wordJa = '食べる';
    card.content.alternateAnswers = ['たべる'];
    expect(shown(card, 'vocab_type_word_from_clue', 'たべます')).toBe(
      'たべます',
    );
    // The alternate itself still shows the card's main spelling.
    expect(shown(card, 'vocab_type_word_from_clue', 'たべる')).toBe('食べる');
  });

  it('swaps the whole-word reading to match the shown form', () => {
    expect(readingForDisplayedAnswer('たべる', '食べます')).toBe('たべます');
    expect(readingForDisplayedAnswer('たべます', '食べる')).toBe('たべる');
    expect(readingForDisplayedAnswer('たべる', '食べる')).toBe('たべる');
    expect(readingForDisplayedAnswer('ねこ', '猫')).toBe('ねこ');
    expect(readingForDisplayedAnswer(undefined, '食べます')).toBeUndefined();
    // Punctuation or an ending that isn't a politeness swap keeps the reading.
    expect(readingForDisplayedAnswer('けっこう', '結構〜')).toBe('けっこう');
    expect(
      readingForDisplayedAnswer('たべる/たべます', '食べる/食べます'),
    ).toBe('たべる/たべます');
  });
});
