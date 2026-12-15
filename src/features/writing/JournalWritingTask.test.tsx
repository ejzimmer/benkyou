import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncExternalStore } from 'react';
import { resetDatabase } from '../../test/db';
import { useFakeClock } from '../../test/fakeClock';
import { HabitBar } from './HabitBar';
import type { WeeklyTask } from './journalWritingTask';

const journal = {
  weeklyTasks: {} as Record<string, WeeklyTask>,
  listeners: new Set<() => void>(),
  updateTask(task: WeeklyTask) {
    journal.weeklyTasks = { ...journal.weeklyTasks, [task.id]: task };
    journal.listeners.forEach((onChange) => onChange());
  },
};

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, onChange: (user: unknown) => void) => {
    onChange({ uid: 'erin' });
    return () => {};
  },
}));

vi.mock('../media/journalStorage', () => ({
  getJournalAuth: () => ({}),
  hydrateJournalStorage: () => Promise.resolve(),
  getJournalStorage: () => ({
    context: {
      useValue: () => ({
        value: useSyncExternalStore(
          (onChange) => {
            journal.listeners.add(onChange);
            return () => journal.listeners.delete(onChange);
          },
          () => journal.weeklyTasks,
        ),
      }),
      updateItem: (_path: string, task: WeeklyTask) => journal.updateTask(task),
    },
  }),
}));

const saturdayMorning = Temporal.ZonedDateTime.from(
  '2026-12-12T09:00[Australia/Melbourne]',
);
const saturday = saturdayMorning.toPlainDate();

const writingTask: WeeklyTask = {
  id: 'writing',
  description: '作文',
  completed: ['2026-12-08'],
};
const runningTask: WeeklyTask = {
  id: 'running',
  description: '走る',
  completed: ['2026-12-09'],
};

function passTime(duration: Temporal.DurationLike) {
  return act(() =>
    vi.advanceTimersByTimeAsync(
      Temporal.Duration.from(duration).total('milliseconds'),
    ),
  );
}

async function runTimer(lengthLabel: string) {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await user.click(screen.getByRole('button', { name: 'Start timer' }));
  await user.click(screen.getByRole('button', { name: lengthLabel }));
}

function renderHabitBar() {
  render(
    <HabitBar
      today={saturday}
      pastDateOpened={null}
      onOpenDay={() => {}}
      onOpenHistory={() => {}}
      onOpenCorrections={() => {}}
    />,
  );
}

describe("journal's 作文 weekly task", () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
    journal.weeklyTasks = { writing: writingTask, running: runningTask };
    useFakeClock(saturdayMorning);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('when a writing timer runs out', () => {
    it('adds a done for today', async () => {
      renderHabitBar();
      await runTimer('5 minutes');

      await passTime({ minutes: 4 });
      const doneBeforeTheEnd = journal.weeklyTasks.writing.completed;
      await passTime({ minutes: 2 });

      expect(doneBeforeTheEnd).toEqual(['2026-12-08']);
      expect(journal.weeklyTasks.writing.completed).toEqual([
        '2026-12-08',
        '2026-12-12',
      ]);
    });

    it('leaves the other weekly tasks as they were', async () => {
      renderHabitBar();
      await runTimer('5 minutes');

      await passTime({ minutes: 6 });

      expect(journal.weeklyTasks).toEqual({
        writing: { ...writingTask, completed: ['2026-12-08', '2026-12-12'] },
        running: runningTask,
      });
    });

    it('adds only one done for a day with two timers', async () => {
      renderHabitBar();
      await runTimer('5 minutes');
      await passTime({ minutes: 6 });

      await runTimer('5 minutes');
      await passTime({ minutes: 6 });

      expect(journal.weeklyTasks.writing.completed).toEqual([
        '2026-12-08',
        '2026-12-12',
      ]);
    });
  });

  describe('when the task has no dones yet', () => {
    it('adds the first', async () => {
      journal.weeklyTasks = { writing: { id: 'writing', description: '作文' } };
      renderHabitBar();
      await runTimer('5 minutes');

      await passTime({ minutes: 6 });

      expect(journal.weeklyTasks.writing.completed).toEqual(['2026-12-12']);
    });
  });
});
