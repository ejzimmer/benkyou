import type { BenkyouDB } from '../db/schema';
import {
  buildQueuedChangeKey,
  type QueuedChange,
  type SyncedCollection,
} from './cardSyncTypes';

type QueuedChangeListener = () => void;

const queuedChangeListeners = new Set<QueuedChangeListener>();

/** Must run inside a transaction that also writes the row itself, so a
 *  change is never saved without being queued. */
export async function queueChanges(
  database: BenkyouDB,
  collection: SyncedCollection,
  docIds: string[],
  deleted: boolean,
): Promise<void> {
  const queuedAt = Temporal.Now.instant().epochMilliseconds;
  await database.queuedChanges.bulkPut(
    docIds.map((docId) => ({
      key: buildQueuedChangeKey(collection, docId),
      collection,
      docId,
      deleted,
      queuedAt,
      version: crypto.randomUUID(),
    })),
  );
}

export function announceQueuedChanges(): void {
  for (const listener of queuedChangeListeners) listener();
}

export function subscribeToQueuedChanges(
  listener: QueuedChangeListener,
): () => void {
  queuedChangeListeners.add(listener);
  return () => queuedChangeListeners.delete(listener);
}

/** Removes the sent changes, except any queued again while they were being
 *  sent: those still have to go. */
export async function removeSentChanges(
  database: BenkyouDB,
  sent: QueuedChange[],
): Promise<void> {
  await database.transaction('rw', database.queuedChanges, async () => {
    const current = await database.queuedChanges.bulkGet(
      sent.map((change) => change.key),
    );
    await database.queuedChanges.bulkDelete(
      sent
        .filter((change, index) => current[index]?.version === change.version)
        .map((change) => change.key),
    );
  });
}
