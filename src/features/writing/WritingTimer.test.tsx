import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetDatabase } from '../../test/db';
import { useFakeClock } from '../../test/fakeClock';
import { loadWritingEntry } from '../../services/writing';
import { WritingTimer } from './WritingTimer';

const saturdayMorning = Temporal.ZonedDateTime.from(
  '2026-12-12T09:00[Australia/Melbourne]',
);
const saturday = saturdayMorning.toPlainDate();
const onTimeUp = vi.fn();

function passTime(duration: Temporal.DurationLike) {
  return act(() =>
    vi.advanceTimersByTimeAsync(
      Temporal.Duration.from(duration).total('milliseconds'),
    ),
  );
}

async function loadSecondsWritten() {
  return (await loadWritingEntry(saturday))?.secondsWritten;
}

async function startTimer(lengthLabel: string) {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(<WritingTimer date={saturday} onTimeUp={onTimeUp} />);
  await user.click(screen.getByRole('button', { name: 'Start timer' }));
  await user.click(screen.getByRole('button', { name: lengthLabel }));
  return user;
}

describe('WritingTimer', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
    onTimeUp.mockReset();
    useFakeClock(saturdayMorning);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('starting', () => {
    it('offers the timer lengths to choose from', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      render(<WritingTimer date={saturday} onTimeUp={onTimeUp} />);

      await user.click(screen.getByRole('button', { name: 'Start timer' }));

      expect(
        screen.getByRole('group', { name: 'Timer length' }),
      ).toHaveTextContent('5101520');
    });

    describe('after a length was chosen before', () => {
      it('marks that length as chosen', async () => {
        const firstSession = await startTimer('10 minutes');
        await passTime({ minutes: 10 });
        await firstSession.click(
          screen.getByRole('button', { name: 'Start timer' }),
        );

        expect(
          screen.getByRole('button', { name: '10 minutes' }),
        ).toHaveAttribute('aria-pressed', 'true');
      });
    });
  });

  describe('while running with a time limit', () => {
    it('describes the time left', async () => {
      await startTimer('10 minutes');

      await passTime({ minutes: 3 });

      expect(
        screen.getByRole('button', { name: 'Pause' }),
      ).toHaveAccessibleDescription('7:00');
    });

    it('saves the time written every 30 seconds', async () => {
      await startTimer('10 minutes');

      await passTime({ seconds: 31 });

      await vi.waitFor(async () => expect(await loadSecondsWritten()).toBe(30));
    });

    describe('when the time is up', () => {
      it('saves the whole session and can start another', async () => {
        await startTimer('5 minutes');

        await passTime({ minutes: 6 });

        expect(
          screen.getByRole('button', { name: 'Start timer' }),
        ).toBeInTheDocument();
        await vi.waitFor(async () =>
          expect(await loadSecondsWritten()).toBe(300),
        );
      });

      it('says the time is up once', async () => {
        await startTimer('5 minutes');

        await passTime({ minutes: 4 });
        const callsBeforeTheEnd = onTimeUp.mock.calls.length;
        await passTime({ minutes: 2 });

        expect(callsBeforeTheEnd).toBe(0);
        expect(onTimeUp).toHaveBeenCalledOnce();
      });
    });
  });

  describe('with no time limit', () => {
    it('describes the time written so far', async () => {
      await startTimer('No time limit');

      await passTime({ seconds: 90 });

      expect(
        screen.getByRole('button', { name: 'Pause' }),
      ).toHaveAccessibleDescription('1:30');
    });
  });

  describe('pausing', () => {
    it('saves the time written so far', async () => {
      const user = await startTimer('10 minutes');
      await passTime({ seconds: 100 });

      await user.click(screen.getByRole('button', { name: 'Pause' }));

      await vi.waitFor(async () =>
        expect(await loadSecondsWritten()).toBe(100),
      );
    });

    it('stops counting until resumed', async () => {
      const user = await startTimer('10 minutes');
      await passTime({ minutes: 2 });
      await user.click(screen.getByRole('button', { name: 'Pause' }));
      await passTime({ minutes: 5 });

      await user.click(screen.getByRole('button', { name: 'Resume' }));
      await passTime({ minutes: 1 });

      expect(
        screen.getByRole('button', { name: 'Pause' }),
      ).toHaveAccessibleDescription('7:00');
    });
  });

  describe('when the page is hidden', () => {
    it('saves the time written so far', async () => {
      await startTimer('10 minutes');
      await passTime({ seconds: 20 });

      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));

      await vi.waitFor(async () => expect(await loadSecondsWritten()).toBe(20));
    });
  });
});
