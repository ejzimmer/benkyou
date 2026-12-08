import type { BenkyouDB } from '../db/schema';
import {
  SYNCED_COLLECTIONS,
  type CardSyncRemote,
  type OutgoingChange,
  type QueuedChange,
} from './cardSyncTypes';
import { removeSentChanges } from './queuedChanges';
import { logCardSync } from './logCardSync';
import { rememberSyncedVersions } from './syncedVersions';

/** Firestore allows 500 writes per batch. */
const SEND_BATCH_SIZE = 400;

async function buildOutgoingChanges(
  database: BenkyouDB,
  batch: QueuedChange[],
): Promise<OutgoingChange[]> {
  const idsIn = (collection: QueuedChange['collection']) =>
    batch
      .filter((change) => change.collection === collection && !change.deleted)
      .map((change) => change.docId);
  const cards = await database.cards.bulkGet(idsIn('cards'));
  const rows = await database.scheduling.bulkGet(idsIn('scheduling'));
  const cardsById = new Map(
    cards.flatMap((card) => (card ? [[card.id, card]] : [])),
  );
  const rowsById = new Map(rows.flatMap((row) => (row ? [[row.id, row]] : [])));

  return batch.flatMap((change): OutgoingChange[] => {
    const { collection, docId } = change;
    if (change.deleted) return [{ collection, docId, deleted: true }];
    if (collection === 'cards') {
      const card = cardsById.get(docId);
      return card ? [{ collection, docId, deleted: false, data: card }] : [];
    }
    const row = rowsById.get(docId);
    return row ? [{ collection, docId, deleted: false, data: row }] : [];
  });
}

/** Sends every queued change, oldest first, and returns how many were sent. */
export async function sendQueuedChanges(
  database: BenkyouDB,
  remote: CardSyncRemote,
): Promise<number> {
  let sentCount = 0;
  for (;;) {
    const batch = await database.queuedChanges
      .orderBy('queuedAt')
      .limit(SEND_BATCH_SIZE)
      .toArray();
    if (batch.length === 0) return sentCount;

    const outgoing = await buildOutgoingChanges(database, batch);
    if (outgoing.length > 0) await remote.sendChanges(outgoing);
    for (const collection of SYNCED_COLLECTIONS) {
      await rememberSyncedVersions(
        database,
        collection,
        outgoing.flatMap((change) =>
          change.collection === collection && !change.deleted
            ? [change.data]
            : [],
        ),
      );
    }
    await removeSentChanges(database, batch);
    sentCount += outgoing.length;
    logCardSync('sent changes', {
      count: outgoing.length,
      deletions: outgoing.filter((change) => change.deleted).length,
    });
  }
}
