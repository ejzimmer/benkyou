import { vi } from 'vitest';

/** Fakes timers and the clock, with `Temporal.Now` following the fake clock
 *  in `time`'s time zone. Fake IndexedDB runs on `setImmediate`, which stays
 *  real so Dexie keeps working. */
export function useFakeClock(time: Temporal.ZonedDateTime): void {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'Date',
    ],
    shouldAdvanceTime: true,
    now: time.epochMilliseconds,
  });
  const findNow = () => Temporal.Instant.fromEpochMilliseconds(Date.now());
  vi.spyOn(Temporal.Now, 'instant').mockImplementation(findNow);
  vi.spyOn(Temporal.Now, 'timeZoneId').mockReturnValue(time.timeZoneId);
  vi.spyOn(Temporal.Now, 'zonedDateTimeISO').mockImplementation(() =>
    findNow().toZonedDateTimeISO(time.timeZoneId),
  );
  vi.spyOn(Temporal.Now, 'plainDateISO').mockImplementation(() =>
    findNow().toZonedDateTimeISO(time.timeZoneId).toPlainDate(),
  );
}
