import { describe, expect, it } from 'vitest';
import {
  buildCorrectionCardSentence,
  countCorrectionTags,
  findStampShade,
  isDayWritten,
  moveCorrectionsWithEdit,
  splitTextAtCorrections,
  type WritingCorrection,
} from './writing';

const saturday = Temporal.PlainDate.from('2026-12-12');

describe('isDayWritten', () => {
  describe('a day with text', () => {
    it('counts as written', () => {
      expect(
        isDayWritten({
          date: saturday,
          text: '雨',
          secondsWritten: 0,
          corrections: [],
        }),
      ).toBe(true);
    });
  });

  describe('a day whose text is only spaces and line breaks', () => {
    it('doesn’t count as written, however long the timer ran', () => {
      expect(
        isDayWritten({
          date: saturday,
          text: ' \n　',
          secondsWritten: 600,
          corrections: [],
        }),
      ).toBe(false);
    });
  });

  describe('a day with no entry', () => {
    it('doesn’t count as written', () => {
      expect(isDayWritten(undefined)).toBe(false);
    });
  });
});

describe('findStampShade', () => {
  function findShadeAfterMinutes(minutes: number) {
    return findStampShade({
      date: saturday,
      text: '雨',
      secondsWritten: minutes * 60,
      corrections: [],
    });
  }

  describe('a day written without the timer', () => {
    it('gets the palest stamp', () => {
      expect(findShadeAfterMinutes(0)).toBe(1);
    });
  });

  describe('a day with time on the timer', () => {
    it('gets deeper stamps for longer writing', () => {
      expect([5, 6, 10, 11, 20, 21, 60].map(findShadeAfterMinutes)).toEqual([
        1, 2, 2, 3, 3, 4, 4,
      ]);
    });
  });
});

const writing = '映画を見た。とても面白いでした。コーヒーをを飲んだ。';

function correct(
  original: string,
  correction: string,
  tag?: string,
): WritingCorrection {
  const start = writing.indexOf(original);
  return {
    id: original,
    start,
    end: start + original.length,
    original,
    correction,
    ...(tag && { tag }),
  };
}

describe('splitTextAtCorrections', () => {
  describe('with corrections on the writing', () => {
    it('cuts the text around them in reading order', () => {
      const adjective = correct('面白いでした', '面白かったです');
      const particle = correct('をを', 'を');

      expect(splitTextAtCorrections(writing, [particle, adjective])).toEqual([
        { kind: 'text', text: '映画を見た。とても', start: 0 },
        { kind: 'correction', correction: adjective },
        { kind: 'text', text: '。コーヒー', start: 15 },
        { kind: 'correction', correction: particle },
        { kind: 'text', text: '飲んだ。', start: 22 },
      ]);
    });
  });

  describe('when the words under a correction have changed', () => {
    it('shows the text without it', () => {
      const adjective = correct('面白いでした', '面白かったです');

      expect(
        splitTextAtCorrections('映画を見た。とても楽しかった。', [adjective]),
      ).toEqual([
        { kind: 'text', text: '映画を見た。とても楽しかった。', start: 0 },
      ]);
    });
  });
});

describe('buildCorrectionCardSentence', () => {
  it('gives the corrected sentence with a gap where the correction goes', () => {
    const particle = correct('をを', 'を');

    expect(
      buildCorrectionCardSentence(writing, [particle], particle, '___'),
    ).toBe('コーヒー___飲んだ。');
  });

  it('applies the other corrections in the sentence', () => {
    const text = '寒いだから、コーヒーをを飲んだ。';
    const copula = {
      id: 'copula',
      start: 0,
      end: 5,
      original: '寒いだから',
      correction: '寒いから',
    };
    const particle = {
      id: 'particle',
      start: 10,
      end: 12,
      original: 'をを',
      correction: 'を',
    };

    expect(
      buildCorrectionCardSentence(text, [copula, particle], particle, '___'),
    ).toBe('寒いから、コーヒー___飲んだ。');
  });
});

describe('countCorrectionTags', () => {
  it('lists each tag with how often it was used, most used first', () => {
    expect(
      countCorrectionTags([
        correct('をを', 'を', 'を twice'),
        correct('面白いでした', '面白かったです', 'い-adjective past'),
        correct('見た', '見ました', 'を twice'),
        correct('飲んだ', '飲みました'),
      ]),
    ).toEqual([
      { tag: 'を twice', count: 2 },
      { tag: 'い-adjective past', count: 1 },
    ]);
  });
});

describe('moveCorrectionsWithEdit', () => {
  const particle = correct('をを', 'を');

  describe('when the edit is before a correction', () => {
    it('moves the correction along with its words', () => {
      expect(
        moveCorrectionsWithEdit([particle], writing, `昨日、${writing}`),
      ).toEqual([
        { ...particle, start: particle.start + 3, end: particle.end + 3 },
      ]);
    });
  });

  describe('when the edit is after a correction', () => {
    it('leaves the correction where it is', () => {
      expect(
        moveCorrectionsWithEdit(
          [particle],
          writing,
          `${writing}おいしかった。`,
        ),
      ).toEqual([particle]);
    });
  });

  describe('when the edit changes a correction’s words', () => {
    it('keeps the correction as it was', () => {
      expect(
        moveCorrectionsWithEdit(
          [particle],
          writing,
          writing.replace('をを', 'を'),
        ),
      ).toEqual([particle]);
    });
  });
});
