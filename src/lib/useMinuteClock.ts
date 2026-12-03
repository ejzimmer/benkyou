import { useEffect, useState } from 'react';

/** The current time in epoch ms, refreshed once a minute. */
export function useMinuteClock() {
  const [now, setNow] = useState(
    () => Temporal.Now.instant().epochMilliseconds,
  );

  useEffect(() => {
    const timer = setInterval(
      () => setNow(Temporal.Now.instant().epochMilliseconds),
      60_000,
    );
    return () => clearInterval(timer);
  }, []);

  return now;
}
