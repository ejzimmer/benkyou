import { useState } from 'react';
import { useCardSync } from '../cardSync/CardSyncContext';
import { prepareWaniKaniForFlight } from '../wanikani/data/prepareWaniKaniForFlight';
import { getToken } from '../wanikani/token';

const PREPARED_AT_KEY = 'benkyou.preparedForFlightAt';

export type FlightPreparation =
  | { state: 'not-prepared' }
  | { state: 'preparing' }
  | { state: 'prepared'; preparedAt: Temporal.ZonedDateTime }
  | { state: 'failed'; failedParts: string[] };

function readPreparedToday(): FlightPreparation {
  const saved = localStorage.getItem(PREPARED_AT_KEY);
  if (!saved) return { state: 'not-prepared' };
  const preparedAt = Temporal.Instant.from(saved).toZonedDateTimeISO(
    Temporal.Now.timeZoneId(),
  );
  const isToday = preparedAt.toPlainDate().equals(Temporal.Now.plainDateISO());
  return isToday
    ? { state: 'prepared', preparedAt }
    : { state: 'not-prepared' };
}

/** Downloads everything cards and WaniKani need to work with no connection,
 *  and remembers for the rest of the day that it was done. */
export function usePrepareForFlight() {
  const { prepareCardsForFlight } = useCardSync();
  const [preparation, setPreparation] =
    useState<FlightPreparation>(readPreparedToday);

  async function prepareForFlight() {
    setPreparation({ state: 'preparing' });
    const token = getToken();
    const parts = [
      { name: 'cards', prepare: prepareCardsForFlight },
      {
        name: 'WaniKani',
        prepare: async () => {
          if (token) await prepareWaniKaniForFlight(token);
        },
      },
    ];
    const results = await Promise.allSettled(
      parts.map(({ prepare }) => prepare()),
    );
    const failedParts = parts
      .filter((_, index) => results[index].status === 'rejected')
      .map(({ name }) => name);

    if (failedParts.length > 0) {
      setPreparation({ state: 'failed', failedParts });
      return;
    }
    const preparedAt = Temporal.Now.zonedDateTimeISO();
    localStorage.setItem(PREPARED_AT_KEY, preparedAt.toInstant().toString());
    setPreparation({ state: 'prepared', preparedAt });
  }

  return { preparation, prepareForFlight };
}
