import { FieldValue, type DocumentSnapshot } from 'firebase-admin/firestore';
import { stripUndefinedDeep } from '../../src/lib/cardSync/firestoreData';

export const SYNCED_COLLECTION_NAMES = {
  cards: 'cardsV2',
  scheduling: 'schedulesV2',
} as const;

type SyncedDocument<T> = { data?: T; deleted: boolean };

export function readSyncedData<T extends { id: string }>(
  snapshot: DocumentSnapshot,
): T | undefined {
  const document = snapshot.data() as SyncedDocument<T> | undefined;
  if (!document?.data || document.deleted) return undefined;
  return { ...document.data, id: snapshot.id };
}

/** The app's card sync only notices a change whose changedAt the server set. */
export function buildSyncedDocument<T>(data: T) {
  return {
    data: stripUndefinedDeep(data),
    deleted: false,
    changedAt: FieldValue.serverTimestamp(),
  };
}
