import { onAuthStateChanged } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { getJournalAuth, hydrateJournalStorage } from '../media/journalStorage';

/** Journal's calendar can only be read once signed in to journal, and only
 *  trusted once its saved copy on this device has loaded. */
export function useCanReadJournalCalendar() {
  const [canRead, setCanRead] = useState(false);

  useEffect(
    () =>
      onAuthStateChanged(getJournalAuth(), (user) => {
        if (!user) {
          setCanRead(false);
          return;
        }
        hydrateJournalStorage().then(
          () => setCanRead(true),
          () => setCanRead(false),
        );
      }),
    [],
  );

  return canRead;
}
