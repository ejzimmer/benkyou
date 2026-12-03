import { useEffect, useState } from 'react';

export function useNow() {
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
