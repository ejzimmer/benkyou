import { describe, expect, it } from 'vitest';
import {
  findWritingHints,
  mergeWritingHints,
  moveHintsWithEdit,
  type WritingHint,
} from './writingHints';

function findFlaggedWords(text: string): string[] {
  return findWritingHints(text).map((hint) => text.slice(hint.start, hint.end));
}

describe('findWritingHints', () => {
  describe('in writing with common learner slips', () => {
    it.each([
      ['とても面白いでした。', 'いでした'],
      ['とても楽しいかったです。', 'しいかった'],
      ['時間がないでした。', 'ないでした'],
      ['私は学生だです。', 'だです'],
      ['行くつもりですでした。', 'ですでした'],
      ['東京に住んでいるます。', 'るます'],
      ['私の趣味は料理するです。', 'るです'],
      ['犬がいっぱいいるでした。', 'るでした'],
      ['この町は静かなです。', 'なです'],
      ['りんごをを食べました。', 'をを'],
      ['わたしわ　学生です。', 'わたしわ'],
      ['これは私の本でわない。', 'でわ'],
      ['見たいです。。', '。。'],
      ['どこですか？？', '？？'],
    ])('flags the slip in %s', (text, slip) => {
      expect(findFlaggedWords(text)).toEqual([slip]);
    });

    it('explains what to check without giving the correction', () => {
      expect(findWritingHints('とても面白いでした。')).toEqual([
        {
          start: 5,
          end: 9,
          hint: 'い-adjectives form their past tense differently.',
        },
      ]);
    });

    it('lists the hints in the order they appear', () => {
      expect(findFlaggedWords('りんごをを食べた。面白いでした。。')).toEqual([
        'をを',
        'いでした',
        '。。',
      ]);
    });
  });

  describe('in correct writing', () => {
    it.each([
      'きのうは寒かったです。でも、部屋はきれいでした。',
      '猫がかわいかったので、写真を撮りました。',
      'コーヒーがおいしかったです。',
      '雨のせいでした。駅まで十分ぐらいでした。',
      '彼女は来るみたいでした。先生はみんな優しいです。',
      '日曜日はひまでした。本を読んだり、音楽を聞いたりしました。',
      '電話をかけましたが、誰も出ませんでした。',
    ])('finds nothing in %s', (text) => {
      expect(findWritingHints(text)).toEqual([]);
    });
  });
});

describe('moveHintsWithEdit', () => {
  const hint: WritingHint = { start: 3, end: 7, hint: 'Check this.' };
  const text = 'とても面白いでした。';

  describe('when the edit is before the hint', () => {
    it('moves the hint along with its words', () => {
      expect(
        moveHintsWithEdit([hint], text, '昨日はとても面白いでした。'),
      ).toEqual([{ start: 6, end: 10, hint: 'Check this.' }]);
    });
  });

  describe('when the edit is after the hint', () => {
    it('leaves the hint where it is', () => {
      expect(
        moveHintsWithEdit([hint], text, 'とても面白いでした。でも'),
      ).toEqual([hint]);
    });
  });

  describe('when the edit changes the hinted words', () => {
    it('drops the hint', () => {
      expect(moveHintsWithEdit([hint], text, 'とても面白かったです。')).toEqual(
        [],
      );
    });
  });
});

describe('mergeWritingHints', () => {
  it('adds hints for new spots and skips ones that overlap', () => {
    const ownHint = { start: 3, end: 7, hint: 'Own hint.' };
    const overlapping = { start: 5, end: 9, hint: 'Server hint.' };
    const separate = { start: 0, end: 2, hint: 'Server hint.' };

    expect(mergeWritingHints([ownHint], [overlapping, separate])).toEqual([
      separate,
      ownHint,
    ]);
  });

  it('keeps only the first of extra hints that overlap each other', () => {
    const first = { start: 0, end: 4, hint: 'Server hint.' };
    const second = { start: 2, end: 6, hint: 'Server hint.' };

    expect(mergeWritingHints([], [first, second])).toEqual([first]);
  });
});
