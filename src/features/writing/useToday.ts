import { useEffect, useState } from 'react';

function findToday(): Temporal.PlainDate {
  return Temporal.Now.plainDateISO();
}

function measureMillisecondsUntilTomorrow(): number {
  const now = Temporal.Now.zonedDateTimeISO();
  const tomorrow = now.toPlainDate().add({ days: 1 }).toZonedDateTime({
    timeZone: now.timeZoneId,
  });
  return now.until(tomorrow).total('milliseconds');
}

/** Today's local date, moving on to the next day at midnight. */
export function useToday(): Temporal.PlainDate {
  const [today, setToday] = useState(findToday);

  useEffect(() => {
    const timeout = setTimeout(
      () => setToday(findToday()),
      measureMillisecondsUntilTomorrow(),
    );
    return () => clearTimeout(timeout);
  }, [today]);

  return today;
}
