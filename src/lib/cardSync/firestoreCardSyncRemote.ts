import {
  collection,
  doc,
  getCountFromServer,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
  type DocumentSnapshot,
  type Firestore,
} from 'firebase/firestore';
import { stripUndefinedDeep } from '../sync/firestoreData';
import type {
  CardSyncRemote,
  IncomingChange,
  SyncedCollection,
} from './cardSyncTypes';

/** New collections, so the old sync's data stays untouched as a backup. */
const COLLECTION_NAMES: Record<SyncedCollection, string> = {
  cards: 'cardsV2',
  scheduling: 'schedulesV2',
};

type SyncedDocument = {
  data?: IncomingChange['data'];
  deleted: boolean;
  changedAt: Timestamp | null;
};

function readIncomingChange(
  syncedCollection: SyncedCollection,
  snapshot: DocumentSnapshot,
): IncomingChange | null {
  const document = snapshot.data() as SyncedDocument | undefined;
  if (!document?.changedAt) return null;
  return {
    collection: syncedCollection,
    docId: snapshot.id,
    deleted: document.deleted,
    data: document.data,
    changedAtMs: document.changedAt.toMillis(),
  };
}

export function createFirestoreCardSyncRemote(
  firestore: Firestore,
  uid: string,
): CardSyncRemote {
  const getCollection = (syncedCollection: SyncedCollection) =>
    collection(firestore, 'users', uid, COLLECTION_NAMES[syncedCollection]);

  const queryChangesSince = (
    syncedCollection: SyncedCollection,
    sinceMs: number,
  ) =>
    query(
      getCollection(syncedCollection),
      where('changedAt', '>', Timestamp.fromMillis(sinceMs)),
      orderBy('changedAt'),
    );

  return {
    async sendChanges(changes) {
      const batch = writeBatch(firestore);
      for (const change of changes) {
        const ref = doc(getCollection(change.collection), change.docId);
        if (change.deleted) {
          batch.set(
            ref,
            { deleted: true, changedAt: serverTimestamp() },
            { merge: true },
          );
        } else {
          batch.set(ref, {
            data: stripUndefinedDeep(change.data),
            deleted: false,
            changedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    },

    async fetchChangesSince(syncedCollection, sinceMs) {
      const snapshot = await getDocsFromServer(
        queryChangesSince(syncedCollection, sinceMs),
      );
      return snapshot.docs
        .map((document) => readIncomingChange(syncedCollection, document))
        .filter((change) => change !== null);
    },

    watchForChanges(syncedCollection, onChange, onError) {
      const newestChange = query(
        getCollection(syncedCollection),
        orderBy('changedAt', 'desc'),
        limit(1),
      );
      return onSnapshot(newestChange, () => onChange(), onError);
    },

    async countDocuments(syncedCollection) {
      const snapshot = await getCountFromServer(
        getCollection(syncedCollection),
      );
      return snapshot.data().count;
    },
  };
}
