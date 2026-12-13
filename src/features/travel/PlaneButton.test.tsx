import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncExternalStore } from 'react';
import { PlaneButton } from './PlaneButton';
import type { CalendarTask } from './travelCalendar';

const calendar = {
  tasks: {} as Record<string, CalendarTask>,
  listeners: new Set<() => void>(),
  setTasks(tasks: Record<string, CalendarTask>) {
    calendar.tasks = tasks;
    calendar.listeners.forEach((onChange) => onChange());
  },
};

let journalUser: object | null;

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, onChange: (user: unknown) => void) => {
    onChange(journalUser);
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
            calendar.listeners.add(onChange);
            return () => calendar.listeners.delete(onChange);
          },
          () => calendar.tasks,
        ),
      }),
    },
  }),
}));

const prepareCardsForFlight = vi.fn(async () => {});
vi.mock('../cardSync/CardSyncContext', () => ({
  useCardSync: () => ({ prepareCardsForFlight }),
}));

const prepareWaniKaniForFlight = vi.fn<(token: string) => Promise<void>>(
  async () => {},
);
vi.mock('../wanikani/data/prepareWaniKaniForFlight', () => ({
  prepareWaniKaniForFlight: (token: string) => prepareWaniKaniForFlight(token),
}));

const today = Temporal.Now.plainDateISO();

function createTrip(start: Temporal.PlainDate, end: Temporal.PlainDate) {
  return {
    category: '✈️',
    dueDate: start.toString(),
    endDate: end.toString(),
  };
}

const tripToday = createTrip(
  today.subtract({ days: 1 }),
  today.add({ days: 2 }),
);

describe('PlaneButton', () => {
  beforeEach(() => {
    journalUser = { uid: 'erin' };
    calendar.tasks = { trip: tripToday };
    localStorage.clear();
    localStorage.setItem('yomu.token', 'wanikani-token');
    prepareCardsForFlight.mockReset();
    prepareWaniKaniForFlight.mockReset();
  });

  describe('on a day journal has a trip', () => {
    it('offers to download for the flight', async () => {
      render(<PlaneButton />);

      expect(
        await screen.findByRole('button', { name: 'Download for the flight' }),
      ).toBeEnabled();
    });

    describe('pressing it', () => {
      it('downloads cards and WaniKani', async () => {
        const user = userEvent.setup();
        render(<PlaneButton />);

        await user.click(
          await screen.findByRole('button', {
            name: 'Download for the flight',
          }),
        );

        expect(prepareCardsForFlight).toHaveBeenCalledTimes(1);
        expect(prepareWaniKaniForFlight).toHaveBeenCalledWith('wanikani-token');
      });

      it('says when everything is ready', async () => {
        const user = userEvent.setup();
        render(<PlaneButton />);

        await user.click(
          await screen.findByRole('button', {
            name: 'Download for the flight',
          }),
        );

        expect(
          await screen.findByRole('button', { name: /^Ready to fly/ }),
        ).toBeInTheDocument();
      });

      it('says which part failed to download', async () => {
        prepareWaniKaniForFlight.mockRejectedValue(new TypeError('offline'));
        const user = userEvent.setup();
        render(<PlaneButton />);

        await user.click(
          await screen.findByRole('button', {
            name: 'Download for the flight',
          }),
        );

        expect(
          await screen.findByRole('button', {
            name: "Couldn't download WaniKani",
          }),
        ).toBeEnabled();
      });

      it('only downloads cards without a WaniKani key', async () => {
        localStorage.removeItem('yomu.token');
        const user = userEvent.setup();
        render(<PlaneButton />);

        await user.click(
          await screen.findByRole('button', {
            name: 'Download for the flight',
          }),
        );

        await screen.findByRole('button', { name: /^Ready to fly/ });
        expect(prepareCardsForFlight).toHaveBeenCalledTimes(1);
        expect(prepareWaniKaniForFlight).not.toHaveBeenCalled();
      });
    });

    describe('when everything was downloaded earlier today', () => {
      it('still says it is ready after reopening', async () => {
        const user = userEvent.setup();
        const { unmount } = render(<PlaneButton />);
        await user.click(
          await screen.findByRole('button', {
            name: 'Download for the flight',
          }),
        );
        await screen.findByRole('button', { name: /^Ready to fly/ });
        unmount();

        render(<PlaneButton />);

        expect(
          await screen.findByRole('button', { name: /^Ready to fly/ }),
        ).toBeInTheDocument();
      });
    });

    describe('when the trip is taken out of the calendar', () => {
      it('stops showing the button', async () => {
        render(<PlaneButton />);
        const button = await screen.findByRole('button', {
          name: 'Download for the flight',
        });

        act(() => calendar.setTasks({}));

        expect(button).not.toBeInTheDocument();
      });
    });
  });

  describe('when a trip covering today is added to the calendar', () => {
    it('shows the button', async () => {
      calendar.tasks = {
        later: createTrip(today.add({ days: 5 }), today.add({ days: 9 })),
      };
      render(<PlaneButton />);
      await waitFor(() => expect(calendar.listeners.size).toBe(1));

      act(() => calendar.setTasks({ ...calendar.tasks, trip: tripToday }));

      expect(
        await screen.findByRole('button', { name: 'Download for the flight' }),
      ).toBeInTheDocument();
    });
  });
});
