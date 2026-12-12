import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetDatabase } from '../../test/db';
import { useFakeClock } from '../../test/fakeClock';
import { db } from '../../lib/db/schema';
import { loadWritingEntry } from '../../services/writing';
import { WritingTab } from './WritingTab';

const saturdayMorning = Temporal.ZonedDateTime.from(
  '2026-12-12T09:00[Australia/Melbourne]',
);
const saturday = saturdayMorning.toPlainDate();

async function seedEntry(
  date: string,
  text: string,
  minutes: number,
  continuedFrom?: string,
) {
  await db.writingEntries.put({
    date,
    text,
    secondsWritten: minutes * 60,
    ...(continuedFrom && { continuedFrom }),
    updatedAt: 0,
  });
}

function setUpUser() {
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
}

describe('continuing an earlier piece of writing', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
    useFakeClock(saturdayMorning);
    await seedEntry('2026-12-08', 'パン屋ができた。', 6);
    await seedEntry(
      '2026-12-10',
      'パン屋ができた。並んでみた。',
      14,
      '2026-12-08',
    );
    await seedEntry('2026-12-11', '母に電話した。', 9);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('tapping a past day’s stamp once', () => {
    it('opens the day without changing today', async () => {
      const user = setUpUser();
      render(<WritingTab />);

      await user.click(
        await screen.findByRole('button', { name: '12月11日（金） · 9 min' }),
      );

      expect(
        await screen.findByRole('heading', { name: '12月11日（金）' }),
      ).toBeInTheDocument();
      expect(
        screen.getAllByRole('button', {
          name: 'Continue writing from 12月11日（金）',
        }),
      ).not.toHaveLength(0);
      expect(await loadWritingEntry(saturday)).toBeUndefined();
    });
  });

  describe('tapping the same stamp again', () => {
    it('puts that piece on today’s sheet, with the caret at its end', async () => {
      const user = setUpUser();
      render(<WritingTab />);
      const recentDays = screen.getByRole('list', { name: 'Recent days' });

      await user.click(
        await within(recentDays).findByRole('button', {
          name: '12月11日（金） · 9 min',
        }),
      );
      await user.click(
        await screen.findByRole('heading', { name: '12月11日（金）' }),
      );
      await user.click(
        await within(recentDays).findByRole('button', {
          name: 'Continue writing from 12月11日（金）',
        }),
      );

      const editor = await screen.findByRole('textbox', {
        name: '12月12日（土）',
      });
      await waitFor(() => expect(editor).toHaveValue('母に電話した。'));
      expect(editor).toHaveFocus();
      expect(editor).toHaveProperty('selectionStart', '母に電話した。'.length);
    });
  });

  describe('double-clicking a past day’s stamp', () => {
    it('only opens the day', async () => {
      const user = setUpUser();
      render(<WritingTab />);

      await user.dblClick(
        await screen.findByRole('button', { name: '12月11日（金） · 9 min' }),
      );

      expect(
        await screen.findByRole('heading', { name: '12月11日（金）' }),
      ).toBeInTheDocument();
      expect(await loadWritingEntry(saturday)).toBeUndefined();
    });
  });

  describe('using the stamp on the opened sheet', () => {
    it('copies the piece into today and leaves the old day alone', async () => {
      const user = setUpUser();
      render(<WritingTab />);

      await user.click(
        await screen.findByRole('button', { name: '12月10日（木） · 14 min' }),
      );
      const sheet = screen.getByRole('heading', { name: '12月10日（木）' })
        .parentElement!.parentElement!;
      await user.click(
        within(sheet).getByRole('button', {
          name: 'Continue writing from 12月10日（木）',
        }),
      );

      expect(
        await screen.findByRole('textbox', { name: '12月12日（土）' }),
      ).toHaveValue('パン屋ができた。並んでみた。');
      expect(
        (await loadWritingEntry(saturday))?.continuedFrom?.toString(),
      ).toBe('2026-12-10');
      expect(
        (await loadWritingEntry(Temporal.PlainDate.from('2026-12-10')))?.text,
      ).toBe('パン屋ができた。並んでみた。');
    });
  });

  describe('a piece worked on over several days', () => {
    it('shows the time spent on each day', async () => {
      const user = setUpUser();
      render(<WritingTab />);

      await user.click(
        await screen.findByRole('button', { name: '12月10日（木） · 14 min' }),
      );

      const ribbon = await screen.findByRole('list', {
        name: 'Time on this piece',
      });
      expect(
        within(ribbon)
          .getAllByRole('listitem')
          .map((day) => day.getAttribute('aria-label')),
      ).toEqual(['12月8日（火） · 6 min', '12月10日（木） · 14 min']);
    });

    it('describes the total time, rounded once', async () => {
      const user = setUpUser();
      render(<WritingTab />);

      await user.click(
        await screen.findByRole('button', { name: '12月10日（木） · 14 min' }),
      );

      expect(
        await screen.findByRole('list', { name: 'Time on this piece' }),
      ).toHaveAccessibleDescription('Total 20 min');
    });
  });
});
