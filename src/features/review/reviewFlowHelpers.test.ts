import { describe, expect, it } from 'vitest';
import {
  getAlternateAnswersFor,
  answerMissingKanji,
  answersMatch,
  appliesConfusedWordCheck,
  getDisplayedCorrectAnswer,
  getReadingForDisplayedAnswer,
  getExpectedAnswer,
  hasMissingDoubledN,
  hasNonHiraganaReadingAnswer,
  isReadingTypingMode,
  getReadingForConstruction,
  requiresTyping,
  getVocabExampleReadings,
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
  describe('requiresTyping', () => {
    it('is true for the typed modes only', () => {
      expect(requiresTyping('vocab_oral_en')).toBe(false);
      expect(requiresTyping('vocab_type_reading')).toBe(true);
    });

    it('covers the gap reading mode, which isReadingTypingMode also counts', () => {
      expect(requiresTyping('grammar_type_reading')).toBe(true);
      expect(isReadingTypingMode('grammar_type_reading')).toBe(true);
      expect(isReadingTypingMode('vocab_type_reading')).toBe(true);
      expect(isReadingTypingMode('grammar_type_construction')).toBe(false);
    });
  });

  describe('appliesConfusedWordCheck', () => {
    it('is true for the type-the-word and gap modes only', () => {
      expect(appliesConfusedWordCheck('vocab_type_word_from_clue')).toBe(true);
      expect(appliesConfusedWordCheck('grammar_type_construction')).toBe(true);
      expect(appliesConfusedWordCheck('vocab_type_reading')).toBe(false);
      expect(appliesConfusedWordCheck('vocab_oral_en')).toBe(false);
      expect(appliesConfusedWordCheck('grammar_type_reading')).toBe(false);
      expect(appliesConfusedWordCheck('grammar_oral_meaning')).toBe(false);
    });
  });

  describe('getExpectedAnswer', () => {
    it("gives the card's main answer for each mode", () => {
      const c = vocabCard();
      expect(getExpectedAnswer(c, 'vocab_type_reading')).toBe('ねこ');
      expect(getExpectedAnswer(c, 'vocab_type_word_from_clue')).toBe('猫');
    });

    it("joins a phrase word's segment readings in the reading mode", () => {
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
      expect(getExpectedAnswer(c, 'vocab_type_reading')).toBe(
        'けつろん, いたる',
      );
    });

    it("joins a gap answer's segment readings in the gap reading mode", () => {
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
      expect(getExpectedAnswer(c, 'grammar_type_reading')).toBe(
        'けつろん, いたる',
      );
    });

    it("uses the gap answer's own reading in the gap reading mode when it has one", () => {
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
      expect(getExpectedAnswer(c, 'grammar_type_reading')).toBe('かんばしい');
    });
  });

  describe('getVocabExampleReadings', () => {
    it('combines the furigana map with the whole-word reading', () => {
      const c = vocabCard().content;
      expect(
        getVocabExampleReadings({ ...c, readings: { 大好き: 'だいすき' } }),
      ).toEqual({ 大好き: 'だいすき', 猫: 'ねこ' });
    });

    it("keeps the map's own entry for the word", () => {
      const c = vocabCard().content;
      expect(
        getVocabExampleReadings({ ...c, readings: { 猫: 'みょう' } }),
      ).toEqual({
        猫: 'みょう',
      });
    });

    it('leaves out the word reading for a kana-only word', () => {
      expect(
        getVocabExampleReadings({
          wordJa: 'ねこ',
          reading: 'ねこ',
          definitionsEn: [],
          images: [],
          exampleSentences: [],
        }),
      ).toEqual({});
    });
  });

  describe('answersMatch', () => {
    it('accepts any separator between segment readings', () => {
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

    it('ignores the 〜 affix marker and tilde variants', () => {
      expect(answersMatch('vocab_type_word_from_clue', '旧', '旧〜')).toBe(
        true,
      );
      expect(answersMatch('vocab_type_word_from_clue', '旧~', '旧〜')).toBe(
        true,
      );
      expect(answersMatch('vocab_type_word_from_clue', '旧～', '旧〜')).toBe(
        true,
      );
      expect(answersMatch('vocab_type_word_from_clue', '的', '〜的')).toBe(
        true,
      );
      expect(answersMatch('vocab_type_reading', 'きゅう', 'きゅう〜')).toBe(
        true,
      );
      expect(
        answersMatch(
          'grammar_type_construction',
          'たり、たり',
          '〜たり、〜たり',
        ),
      ).toBe(true);
      // Only the marker is forgiven — a different word is still wrong.
      expect(answersMatch('vocab_type_word_from_clue', '新', '旧〜')).toBe(
        false,
      );
    });

    it('treats hiragana and katakana as the same', () => {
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

    it('treats Arabic numerals as the kanji for the whole number', () => {
      expect(answersMatch('vocab_type_word_from_clue', '一時', '1時')).toBe(
        true,
      );
      expect(answersMatch('vocab_type_word_from_clue', '1時', '一時')).toBe(
        true,
      );
      expect(answersMatch('vocab_type_word_from_clue', '十一', '11')).toBe(
        true,
      );
      expect(answersMatch('vocab_type_word_from_clue', '11', '十一')).toBe(
        true,
      );
      expect(answersMatch('vocab_type_word_from_clue', '一一', '11')).toBe(
        false,
      );
      expect(answersMatch('vocab_type_word_from_clue', '11', '一一')).toBe(
        false,
      );
      expect(
        answersMatch('grammar_type_construction', '三時、五分', '3時, 5分'),
      ).toBe(true);
    });

    it('treats the kana scripts as the same in multi-part answers and / alternates', () => {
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
  });

  describe('getDisplayedCorrectAnswer', () => {
    it("keeps the card's 〜 when only the marker was left off", () => {
      expect(
        getDisplayedCorrectAnswer('vocab_type_word_from_clue', '旧', '旧〜'),
      ).toBe('旧〜');
    });

    it('shows a typed numeral variant', () => {
      expect(
        getDisplayedCorrectAnswer('vocab_type_word_from_clue', '1回', '一回'),
      ).toBe('1回');
      expect(
        getDisplayedCorrectAnswer(
          'vocab_type_word_from_clue',
          '1回',
          '一度/一回',
        ),
      ).toBe('1回');
      // Exact, kana-script-only and wrong answers keep the card's spelling.
      expect(
        getDisplayedCorrectAnswer('vocab_type_word_from_clue', '一回', '一回'),
      ).toBe('一回');
      expect(
        getDisplayedCorrectAnswer('vocab_type_reading', 'こーひー', 'コーヒー'),
      ).toBe('コーヒー');
      expect(
        getDisplayedCorrectAnswer('vocab_type_word_from_clue', '2回', '一回'),
      ).toBe('一回');
      expect(
        getDisplayedCorrectAnswer(
          'grammar_type_construction',
          'は、が',
          'は, が',
        ),
      ).toBe('は, が');
    });
  });

  describe('hasNonHiraganaReadingAnswer', () => {
    it('allows the separator between hiragana segments', () => {
      expect(hasNonHiraganaReadingAnswer('けつろん, いたる')).toBe(false);
      expect(hasNonHiraganaReadingAnswer('けつろん、いたる')).toBe(false);
      expect(hasNonHiraganaReadingAnswer('けつろん')).toBe(false);
    });

    it('catches kanji or katakana within a segment', () => {
      expect(hasNonHiraganaReadingAnswer('結論, いたる')).toBe(true);
      expect(hasNonHiraganaReadingAnswer('ケツロン')).toBe(true);
    });
  });

  describe('warnsNonHiraganaReading', () => {
    it('flags kanji or katakana, except when that is the answer', () => {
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
      expect(
        warnsNonHiraganaReading(c, 'vocab_type_word_from_clue', '猫'),
      ).toBe(false);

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
        warnsNonHiraganaReading(
          katakanaReading,
          'vocab_type_reading',
          'コーラ',
        ),
      ).toBe(true);
    });
  });

  describe('answerMissingKanji', () => {
    it('flags a kana-only answer when the word has kanji', () => {
      expect(answerMissingKanji('ねこ', '猫')).toBe(true);
      expect(answerMissingKanji('猫', '猫')).toBe(false);
    });

    it('leaves a kana-only word alone', () => {
      expect(answerMissingKanji('ねこ', 'ねこ')).toBe(false);
    });

    it('flags a multi-gap answer with a kana-only gap', () => {
      expect(answerMissingKanji('そのけつろん、至る', 'その結論、至る')).toBe(
        true,
      );
      expect(answerMissingKanji('その結論、至る', 'その結論、至る')).toBe(
        false,
      );
    });

    it('leaves an answer with the wrong number of gaps alone', () => {
      expect(answerMissingKanji('けつろん', '結論、至る')).toBe(false);
    });
  });

  describe('hasMissingDoubledN', () => {
    it('flags a reading missing a doubled n', () => {
      expect(hasMissingDoubledN('うねいしゃ', 'うんえいしゃ')).toBe(true);
    });

    it('flags just the affected segment of a multi-gap answer', () => {
      expect(hasMissingDoubledN('けつろん, さない', 'けつろん, さんあい')).toBe(
        true,
      );
    });

    it('leaves a correct answer alone', () => {
      expect(hasMissingDoubledN('うんえいしゃ', 'うんえいしゃ')).toBe(false);
    });

    it('leaves a wrong answer with a different mistake alone', () => {
      expect(hasMissingDoubledN('ねこ', 'いぬ')).toBe(false);
    });

    it('leaves an answer with the wrong number of segments alone', () => {
      expect(hasMissingDoubledN('さない', 'けつろん, さんあい')).toBe(false);
    });

    it('needs every differing segment to come from the n slip', () => {
      // First segment has an unrelated typo, second is the n slip — not a pure case.
      expect(hasMissingDoubledN('ねほん, さない', 'にほん, さんあい')).toBe(
        false,
      );
    });
  });

  describe('getReadingForConstruction', () => {
    it('joins the furigana map when it covers every kanji', () => {
      expect(
        getReadingForConstruction('結論に至る', {
          結論: 'けつろん',
          至る: 'いたる',
        }),
      ).toBe('けつろんにいたる');
    });

    it('gives no reading from a map that misses some kanji', () => {
      // "けつろん" is not the reading of 結論に至る — the phrase is annotated
      // cluster by cluster instead.
      expect(
        getReadingForConstruction('結論に至る', { 結論: 'けつろん' }),
      ).toBeUndefined();
      expect(getReadingForConstruction('結論に至る', {})).toBeUndefined();
    });
  });
});

describe('reviewFlowHelpers with alternate accepted answers', () => {
  it("accepts any of the card's alternate answers in the word modes only", () => {
    const card = vocabCard();
    card.content.alternateAnswers = ['ねこ', ' '];
    expect(getAlternateAnswersFor(card, 'vocab_type_word_from_clue')).toEqual([
      'ねこ',
    ]);
    expect(getAlternateAnswersFor(card, 'vocab_type_reading')).toEqual([]);
    expect(
      answersMatch('vocab_type_word_from_clue', 'ねこ', '猫', ['ねこ']),
    ).toBe(true);
    expect(answersMatch('vocab_type_word_from_clue', 'ねこ', '猫')).toBe(false);
  });

  it("still shows the card's own spelling when an alternate matched", () => {
    expect(
      getDisplayedCorrectAnswer('vocab_type_word_from_clue', 'ねこ', '猫'),
    ).toBe('猫');
  });
});

describe('reviewFlowHelpers with plain and polite forms', () => {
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
      getExpectedAnswer(card, mode),
      getAlternateAnswersFor(card, mode),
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
  ) =>
    getDisplayedCorrectAnswer(mode, typed, getExpectedAnswer(card, mode), card);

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
    expect(getReadingForDisplayedAnswer('たべる', '食べます')).toBe('たべます');
    expect(getReadingForDisplayedAnswer('たべます', '食べる')).toBe('たべる');
    expect(getReadingForDisplayedAnswer('たべる', '食べる')).toBe('たべる');
    expect(getReadingForDisplayedAnswer('ねこ', '猫')).toBe('ねこ');
    expect(getReadingForDisplayedAnswer(undefined, '食べます')).toBeUndefined();
    // Punctuation or an ending that isn't a politeness swap keeps the reading.
    expect(getReadingForDisplayedAnswer('けっこう', '結構〜')).toBe('けっこう');
    expect(
      getReadingForDisplayedAnswer('たべる/たべます', '食べる/食べます'),
    ).toBe('たべる/たべます');
  });
});
