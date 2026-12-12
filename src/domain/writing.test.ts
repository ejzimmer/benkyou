import { describe, expect, it } from 'vitest';
import { findStampShade, isDayWritten } from './writing';

const saturday = Temporal.PlainDate.from('2026-12-12');

describe('isDayWritten', () => {
  describe('a day with text', () => {
    it('counts as written', () => {
      expect(
        isDayWritten({ date: saturday, text: '雨', secondsWritten: 0 }),
      ).toBe(true);
    });
  });

  describe('a day whose text is only spaces and line breaks', () => {
    it('doesn’t count as written, however long the timer ran', () => {
      expect(
        isDayWritten({ date: saturday, text: ' \n　', secondsWritten: 600 }),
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
