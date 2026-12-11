import { useCallback, useEffect, useState } from 'react';
import { db } from '../../lib/db/schema';
import { getFirestoreDb } from '../../lib/firebase';
import { createFirestoreCardSyncRemote } from '../../lib/cardSync/firestoreCardSyncRemote';
import { logCardSync } from '../../lib/cardSync/logCardSync';
import {
  clearCardsOnDevice,
  countCardsOnDevice,
  hasMovedToCardSync,
  markMovedToCardSync,
  queueDeviceCardsForCloud,
  type DeviceCardCounts,
} from '../../lib/cardSync/moveToCardSync';

export type MoveToCardSyncState =
  | { status: 'unavailable' }
  | { status: 'checking' }
  | { status: 'copy-needed'; deviceCounts: DeviceCardCounts }
  | { status: 'replace-needed'; cloudCardCount: number }
  | { status: 'moving' }
  | { status: 'moved' };

async function checkWhichMoveIsNeeded(
  uid: string,
): Promise<MoveToCardSyncState> {
  const firestore = getFirestoreDb();
  if (!firestore) return { status: 'unavailable' };
  const cloudCardCount = await createFirestoreCardSyncRemote(
    firestore,
    uid,
  ).countDocuments('cards');
  if (cloudCardCount > 0) return { status: 'replace-needed', cloudCardCount };
  return { status: 'copy-needed', deviceCounts: await countCardsOnDevice(db) };
}

/** A device moves to the new card sync once: the first one copies its cards
 *  to the new cloud collections, and every other one replaces its cards with
 *  that copy. */
export function useMoveToCardSync(uid: string | null) {
  const [state, setState] = useState<MoveToCardSyncState>({
    status: 'unavailable',
  });

  useEffect(() => {
    if (!uid) {
      setState({ status: 'unavailable' });
      return;
    }
    if (hasMovedToCardSync(uid)) {
      setState({ status: 'moved' });
      return;
    }
    let cancelled = false;
    const check = () => {
      if (hasMovedToCardSync(uid)) return;
      setState({ status: 'checking' });
      checkWhichMoveIsNeeded(uid)
        .then((nextState) => {
          if (!cancelled) setState(nextState);
        })
        .catch((error) => {
          logCardSync('checking the cloud copy failed', {
            error: String(error),
          });
          if (!cancelled) setState({ status: 'unavailable' });
        });
    };
    check();
    window.addEventListener('online', check);
    return () => {
      cancelled = true;
      window.removeEventListener('online', check);
    };
  }, [uid]);

  const moveToCardSync = useCallback(async () => {
    if (!uid) return;
    const move =
      state.status === 'copy-needed'
        ? queueDeviceCardsForCloud
        : state.status === 'replace-needed'
          ? clearCardsOnDevice
          : null;
    if (!move) return;
    const stateBeforeMove = state;
    setState({ status: 'moving' });
    logCardSync('moving to new sync', { from: state.status });
    try {
      await move(db);
    } catch (error) {
      setState(stateBeforeMove);
      throw error;
    }
    markMovedToCardSync(uid);
    setState({ status: 'moved' });
  }, [uid, state]);

  return { moveState: state, moveToCardSync };
}
