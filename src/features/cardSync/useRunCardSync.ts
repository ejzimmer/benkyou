import { useEffect, useRef } from 'react';
import { db } from '../../lib/db/schema';
import { getFirebaseStorage, getFirestoreDb } from '../../lib/firebase';
import {
  createCardSync,
  type CardSync,
} from '../../lib/cardSync/createCardSync';
import type { CardSyncHandlers } from '../../lib/cardSync/cardSyncTypes';
import { createFirestoreCardSyncRemote } from '../../lib/cardSync/firestoreCardSyncRemote';
import { createStorageCardImageRemote } from '../../lib/cardSync/storageCardImageRemote';
import { logCardSync } from '../../lib/cardSync/logCardSync';

function waitForAbort(signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) =>
    signal.addEventListener('abort', () => resolve(), { once: true }),
  );
}

/** When the app is open in several tabs, only the tab holding the lock
 *  syncs: the others see its changes through the shared database. */
export function useRunCardSync(uid: string | null, handlers: CardSyncHandlers) {
  const runningSyncRef = useRef<CardSync | null>(null);

  useEffect(() => {
    if (!uid) return;
    const firestore = getFirestoreDb();
    const storage = getFirebaseStorage();
    if (!firestore || !storage) return;
    const sync = createCardSync({
      database: db,
      remote: createFirestoreCardSyncRemote(firestore, uid),
      images: createStorageCardImageRemote(storage, uid),
      handlers,
    });
    const controller = new AbortController();
    navigator.locks
      .request(
        `benkyou-card-sync-${uid}`,
        { signal: controller.signal },
        async () => {
          runningSyncRef.current = sync;
          logCardSync('started');
          await sync.start();
          await waitForAbort(controller.signal);
        },
      )
      .catch(() => {})
      .finally(() => {
        sync.stop();
        if (runningSyncRef.current === sync) runningSyncRef.current = null;
      });
    return () => controller.abort();
  }, [uid, handlers]);

  return runningSyncRef;
}
