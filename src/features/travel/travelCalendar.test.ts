import { describe, expect, it } from 'vitest';
import { isTravellingOn, type CalendarTask } from './travelCalendar';

const day = Temporal.PlainDate.from('2026-12-20');

function createTrip(dueDate: string, endDate?: string): CalendarTask {
  return { category: '✈️', dueDate, endDate };
}

describe('isTravellingOn', () => {
  describe('with a trip spanning several days', () => {
    const trip = createTrip('2026-12-18', '2026-12-22');

    it('is travelling on a day in the middle', () => {
      expect(isTravellingOn([trip], day)).toBe(true);
    });

    it('is travelling on the first day', () => {
      expect(
        isTravellingOn([trip], Temporal.PlainDate.from('2026-12-18')),
      ).toBe(true);
    });

    it('is travelling on the last day', () => {
      expect(
        isTravellingOn([trip], Temporal.PlainDate.from('2026-12-22')),
      ).toBe(true);
    });

    it('is not travelling the day after it ends', () => {
      expect(
        isTravellingOn([trip], Temporal.PlainDate.from('2026-12-23')),
      ).toBe(false);
    });

    it('is not travelling the day before it starts', () => {
      expect(
        isTravellingOn([trip], Temporal.PlainDate.from('2026-12-17')),
      ).toBe(false);
    });
  });

  describe('with a one-day trip', () => {
    it('is travelling that day when the end date is empty', () => {
      expect(isTravellingOn([createTrip('2026-12-20', '')], day)).toBe(true);
    });

    it('is travelling that day when there is no end date', () => {
      expect(isTravellingOn([createTrip('2026-12-20')], day)).toBe(true);
    });
  });

  describe('with a task in another category covering the day', () => {
    it('is not travelling', () => {
      const task = {
        category: '🏠',
        dueDate: '2026-12-19',
        endDate: '2026-12-21',
      };

      expect(isTravellingOn([task], day)).toBe(false);
    });
  });
});
