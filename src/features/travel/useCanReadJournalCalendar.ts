import { onAuthStateChanged } from 'firebase/auth';
import { useEffect, useState } from 'react';
import {
  getJournalAuth,
  hydrateJournalStorage,
} from '../media/journalStorage';

/** Journal's calendar can only be read once signed in to journal, and only
 *  trusted once its saved copy on this device has loaded. */
export function useCanReadJournalCalendar() {
  const [canRead, setCanRead] = useState(false);

  useEffect(() => {
    let signInCount = 0;
    const stopListening = onAuthStateChanged(getJournalAuth(), (user) => {
      const signIn = ++signInCount;
      setCanRead(false);
      if (!user) return;
      void hydrateJournalStorage()
        .then(() => {
          if (signIn === signInCount) setCanRead(true);
        })
        .catch(() => {});
    });
    return () => {
      signInCount++;
      stopListening();
    };
  }, []);

  return canRead;
}
