import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetDatabase } from '../../test/db';
import { useFakeClock } from '../../test/fakeClock';
import { db } from '../../lib/db/schema';
import { WritingTab } from './WritingTab';

const saturdayMorning = Temporal.ZonedDateTime.from(
  '2026-12-12T09:00[Australia/Melbourne]',
);

async function seedEntry(date: string, text: string, minutes: number) {
  await db.writingEntries.put({
    date,
    text,
    secondsWritten: minutes * 60,
    updatedAt: 0,
  });
}

async function seedMessyMonth() {
  await seedEntry('2026-11-29', '十一月の終わり\n二行目', 25);
  await seedEntry('2026-12-01', '十二月になった。', 0);
  await seedEntry('2026-12-02', '', 12);
  await seedEntry('2026-12-09', 'パン屋に寄った。', 7);
  await seedEntry('2026-12-10', '公園で散歩した。', 15);
  await seedEntry('2026-12-11', '母に電話した。\nいろいろ話した。', 12);
  await seedEntry('2026-12-12', '今日は雨。', 3);
}

function setUpUser() {
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
}

describe('writing history', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
    useFakeClock(saturdayMorning);
    await seedMessyMonth();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('the recent days under the sheet', () => {
    it('has a stamp to open each written day, with its minutes', async () => {
      render(<WritingTab />);
      const recentDays = screen.getByRole('list', { name: 'Recent days' });

      expect(
        await within(recentDays).findByRole('button', {
          name: '12月11日（金） · 12 min',
        }),
      ).toBeInTheDocument();
      expect(
        within(recentDays)
          .getAllByRole('button')
          .map((stamp) => stamp.getAttribute('aria-label')),
      ).toEqual([
        '11月29日（日） · 25 min',
        '12月1日（火） · 0 min',
        '12月9日（水） · 7 min',
        '12月10日（木） · 15 min',
        '12月11日（金） · 12 min',
        '12月12日（土） · 3 min',
      ]);
    });

    describe('opening a past day', () => {
      it('shows what was written, read-only', async () => {
        const user = setUpUser();
        render(<WritingTab />);

        await user.click(
          await screen.findByRole('button', {
            name: '12月11日（金） · 12 min',
          }),
        );

        expect(
          await screen.findByRole('heading', { name: '12月11日（金）' }),
        ).toBeInTheDocument();
        expect(
          screen.getByText(/母に電話した。/, { selector: 'p' }),
        ).toHaveTextContent('母に電話した。 いろいろ話した。');
        expect(screen.getByRole('button', { name: 'Today' })).toBeVisible();
      });

      describe('then going back to today', () => {
        it('brings back today’s sheet to write on', async () => {
          const user = setUpUser();
          render(<WritingTab />);
          await user.click(
            await screen.findByRole('button', {
              name: '12月11日（金） · 12 min',
            }),
          );

          await user.click(
            await screen.findByRole('button', { name: 'Today' }),
          );

          expect(
            await screen.findByRole('textbox', { name: '12月12日（土）' }),
          ).toHaveValue('今日は雨。');
        });
      });
    });
  });

  describe('the past writing panel', () => {
    async function openPanel() {
      const user = setUpUser();
      render(<WritingTab />);
      await user.click(screen.getByRole('button', { name: 'Past writing' }));
      return {
        user,
        panel: screen.getByRole('dialog', { name: 'Past writing' }),
      };
    }

    it('lists this month’s written days, newest first', async () => {
      const { panel } = await openPanel();
      const entryList = within(panel).getByRole('list', { name: 'Entries' });

      await vi.waitFor(() =>
        expect(within(entryList).getAllByRole('button')).toHaveLength(5),
      );
      expect(within(entryList).getAllByRole('button')[1]).toHaveTextContent(
        '11母に電話した。',
      );
    });

    it('can’t go past the current month', async () => {
      const { panel } = await openPanel();

      expect(
        within(panel).getByRole('button', { name: 'Next month' }),
      ).toBeDisabled();
    });

    describe('in an earlier month', () => {
      it('shows that month’s writing', async () => {
        const { user, panel } = await openPanel();

        await user.click(
          within(panel).getByRole('button', { name: 'Previous month' }),
        );

        expect(within(panel).getByRole('heading')).toHaveTextContent(
          '2026年11月',
        );
        expect(
          await within(panel).findAllByRole('button', {
            name: '11月29日（日） · 25 min',
          }),
        ).toHaveLength(2);
      });
    });

    describe('after browsing to an earlier month and closing', () => {
      it('opens at the current month again', async () => {
        const { user, panel } = await openPanel();
        await user.click(
          within(panel).getByRole('button', { name: 'Previous month' }),
        );
        await user.click(within(panel).getByRole('button', { name: 'Close' }));

        await user.click(screen.getByRole('button', { name: 'Past writing' }));

        expect(within(panel).getByRole('heading')).toHaveTextContent(
          '2026年12月',
        );
      });
    });

    describe('picking an entry', () => {
      it('opens that day and closes the panel', async () => {
        const { user, panel } = await openPanel();
        const entryList = within(panel).getByRole('list', { name: 'Entries' });

        await user.click(
          await within(entryList).findByRole('button', {
            name: '12月9日（水） · 7 min',
          }),
        );

        expect(panel).not.toHaveAttribute('open');
        expect(
          await screen.findByRole('heading', { name: '12月9日（水）' }),
        ).toBeInTheDocument();
      });
    });
  });
});
