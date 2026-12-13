import { describe, expect, it } from 'vitest';
import type { WritingEntry } from '../../domain/writing';
import { findStreakLinks } from './findStreakLinks';

const today = Temporal.PlainDate.from('2026-12-12');

function buildEntries(texts: Record<string, string>) {
  return new Map<string, WritingEntry>(
    Object.entries(texts).map(([date, text]) => [
      date,
      {
        date: Temporal.PlainDate.from(date),
        text,
        secondsWritten: 300,
        corrections: [],
      },
    ]),
  );
}

describe('findStreakLinks', () => {
  describe('a written day between two written days', () => {
    it('joins both neighbours', () => {
      const entries = buildEntries({
        '2026-12-08': '一',
        '2026-12-09': '二',
        '2026-12-10': '三',
      });

      expect(
        findStreakLinks(Temporal.PlainDate.from('2026-12-09'), entries, today),
      ).toEqual({ joinsPrevious: true, joinsNext: true });
    });
  });

  describe('a written day after a day with only timer time', () => {
    it('starts a new streak', () => {
      const entries = buildEntries({ '2026-12-08': '', '2026-12-09': '二' });

      expect(
        findStreakLinks(Temporal.PlainDate.from('2026-12-09'), entries, today),
      ).toEqual({ joinsPrevious: false, joinsNext: false });
    });
  });

  describe('today, not written yet', () => {
    describe('after a written yesterday', () => {
      it('joins the streak it would extend', () => {
        const entries = buildEntries({ '2026-12-11': '昨日' });

        expect(findStreakLinks(today, entries, today)).toEqual({
          joinsPrevious: true,
          joinsNext: false,
        });
        expect(
          findStreakLinks(today.subtract({ days: 1 }), entries, today)
            .joinsNext,
        ).toBe(true);
      });
    });
  });
});
