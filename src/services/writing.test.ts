import { beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase } from '../test/db';
import {
  addWritingSeconds,
  loadWritingEntry,
  saveWritingText,
} from './writing';

const saturday = Temporal.PlainDate.from('2026-12-12');

describe('writing entries', () => {
  beforeEach(resetDatabase);

  describe('saving a day’s text', () => {
    it('loads back the text saved for that day', async () => {
      await saveWritingText(saturday, '今日は雨だった。');

      const entry = await loadWritingEntry(saturday);

      expect(entry?.text).toBe('今日は雨だった。');
      expect(entry?.date.equals(saturday)).toBe(true);
    });

    it('keeps each day’s writing separate', async () => {
      await saveWritingText(saturday, '土曜日');
      await saveWritingText(saturday.add({ days: 1 }), '日曜日');

      expect((await loadWritingEntry(saturday))?.text).toBe('土曜日');
    });

    describe('when the day already has writing', () => {
      it('replaces the text with the newer version', async () => {
        await saveWritingText(saturday, '今日は');
        await saveWritingText(saturday, '今日は雨だった。');

        expect((await loadWritingEntry(saturday))?.text).toBe(
          '今日は雨だった。',
        );
      });
    });
  });

  describe('adding time spent writing', () => {
    it('adds to the day’s total', async () => {
      await addWritingSeconds(saturday, 300);
      await addWritingSeconds(saturday, 45);

      expect((await loadWritingEntry(saturday))?.secondsWritten).toBe(345);
    });

    it('keeps the day’s text', async () => {
      await saveWritingText(saturday, '雨');
      await addWritingSeconds(saturday, 60);

      expect((await loadWritingEntry(saturday))?.text).toBe('雨');
    });

    describe('then saving new text', () => {
      it('keeps the time already written', async () => {
        await addWritingSeconds(saturday, 60);
        await saveWritingText(saturday, '雨');

        expect((await loadWritingEntry(saturday))?.secondsWritten).toBe(60);
      });
    });
  });
});
