import { describe, expect, it } from 'vitest';
import { isDayWritten } from './writing';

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
