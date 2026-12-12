import { beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase } from '../test/db';
import { loadWritingEntry, saveWritingText } from './writing';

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
});
