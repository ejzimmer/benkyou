import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetDatabase } from '../../test/db';
import { db } from '../../lib/db/schema';
import { loadWritingEntry, saveWritingText } from '../../services/writing';
import { useFakeClock } from '../../test/fakeClock';
import { WritingTab } from './WritingTab';

const saturdayMorning = Temporal.ZonedDateTime.from(
  '2026-12-12T09:00[Australia/Melbourne]',
);
const saturday = saturdayMorning.toPlainDate();

describe('WritingTab', () => {
  beforeEach(async () => {
    await resetDatabase();
    useFakeClock(saturdayMorning);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('on a day with no writing yet', () => {
    it('opens an empty sheet named after today', async () => {
      render(<WritingTab />);

      expect(
        await screen.findByRole('textbox', { name: '12月12日（土）' }),
      ).toHaveValue('');
    });
  });

  describe('on a day that already has writing', () => {
    it('shows what was written', async () => {
      await saveWritingText(saturday, '朝から雨が降っていた。');

      render(<WritingTab />);

      expect(await screen.findByRole('textbox')).toHaveValue(
        '朝から雨が降っていた。',
      );
    });
  });

  describe('after typing', () => {
    it('keeps the writing when the tab is opened again', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { unmount } = render(<WritingTab />);
      await user.type(await screen.findByRole('textbox'), '雨だった。');
      await act(() => vi.advanceTimersByTimeAsync(1000));
      unmount();

      render(<WritingTab />);

      expect(await screen.findByRole('textbox')).toHaveValue('雨だった。');
    });

    it('saves at once when the page is hidden', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      render(<WritingTab />);
      await user.type(await screen.findByRole('textbox'), '雨');

      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));

      await vi.waitFor(async () =>
        expect((await loadWritingEntry(saturday))?.text).toBe('雨'),
      );
    });
  });

  describe('when writing arrives from another device', () => {
    async function receiveWriting(text: string) {
      await act(() =>
        db.writingEntries.put({
          date: saturday.toString(),
          text,
          secondsWritten: 0,
          updatedAt: 2,
        }),
      );
    }

    describe('with nothing typed since the sheet opened', () => {
      it('shows the arrived writing', async () => {
        await saveWritingText(saturday, '朝');
        render(<WritingTab />);
        const sheet = await screen.findByRole('textbox');

        await receiveWriting('朝、電車で書いた。');

        await vi.waitFor(() => expect(sheet).toHaveValue('朝、電車で書いた。'));
      });
    });

    describe('while typing', () => {
      it('keeps what’s being typed', async () => {
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        await saveWritingText(saturday, '朝');
        render(<WritingTab />);
        const sheet = await screen.findByRole('textbox');
        await user.type(sheet, 'ご飯');

        await receiveWriting('朝、電車で書いた。');

        expect(sheet).toHaveValue('朝ご飯');
      });
    });
  });

  describe('at midnight', () => {
    it('moves on to a fresh sheet for the new day', async () => {
      await saveWritingText(saturday, '土曜日の日記');
      render(<WritingTab />);
      await screen.findByRole('textbox', { name: '12月12日（土）' });

      await act(() =>
        vi.advanceTimersByTimeAsync(
          Temporal.Duration.from({ hours: 15 }).total('milliseconds'),
        ),
      );

      expect(
        await screen.findByRole('textbox', { name: '12月13日（日）' }),
      ).toHaveValue('');
    });
  });
});
