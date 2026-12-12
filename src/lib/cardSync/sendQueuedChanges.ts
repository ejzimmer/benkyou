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

type SendPlan = {
  outgoing: OutgoingChange[];
  /** Queued changes this send deals with: sent, or no longer anything to
   *  send. A card waiting for one of its images to upload isn't among them. */
  settled: QueuedChange[];
};

async function planSend(
  database: BenkyouDB,
  batch: QueuedChange[],
  imagesWaitingToUpload: Set<string>,
): Promise<SendPlan> {
  const idsIn = (collection: QueuedChange['collection']) =>
    batch
      .filter((change) => change.collection === collection && !change.deleted)
      .map((change) => change.docId);
  const cards = await database.cards.bulkGet(idsIn('cards'));
  const rows = await database.scheduling.bulkGet(idsIn('scheduling'));
  const writingEntries = await database.writingEntries.bulkGet(
    idsIn('writing'),
  );
  const cardsById = new Map(
    cards.flatMap((card) => (card ? [[card.id, card]] : [])),
  );
  const rowsById = new Map(rows.flatMap((row) => (row ? [[row.id, row]] : [])));
  const writingEntriesByDate = new Map(
    writingEntries.flatMap((entry) => (entry ? [[entry.date, entry]] : [])),
  );

  const plan: SendPlan = { outgoing: [], settled: [] };
  for (const change of batch) {
    const { collection, docId } = change;
    if (change.deleted) {
      plan.outgoing.push({ collection, docId, deleted: true });
    } else if (collection === 'cards') {
      const card = cardsById.get(docId);
      if (card?.content.images.some((id) => imagesWaitingToUpload.has(id))) {
        continue;
      }
      if (card)
        plan.outgoing.push({ collection, docId, deleted: false, data: card });
    } else if (collection === 'writing') {
      const entry = writingEntriesByDate.get(docId);
      if (entry)
        plan.outgoing.push({ collection, docId, deleted: false, data: entry });
    } else {
      const row = rowsById.get(docId);
      if (row)
        plan.outgoing.push({ collection, docId, deleted: false, data: row });
    }
    plan.settled.push(change);
  }
  return plan;
}

/** Sends every queued change, oldest first, and returns how many were sent.
 *  A card goes only once all its images are in the cloud. */
export async function sendQueuedChanges(
  database: BenkyouDB,
  remote: CardSyncRemote,
): Promise<number> {
  const queued = await database.queuedChanges.orderBy('queuedAt').toArray();
  const imagesWaitingToUpload = new Set(
    await database.queuedImageUploads.toCollection().primaryKeys(),
  );
  let sentCount = 0;
  for (let start = 0; start < queued.length; start += SEND_BATCH_SIZE) {
    const { outgoing, settled } = await planSend(
      database,
      queued.slice(start, start + SEND_BATCH_SIZE),
      imagesWaitingToUpload,
    );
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
    await removeSentChanges(database, settled);
    sentCount += outgoing.length;
    logCardSync('sent changes', {
      count: outgoing.length,
      deletions: outgoing.filter((change) => change.deleted).length,
      waitingForImages:
        queued.slice(start, start + SEND_BATCH_SIZE).length - settled.length,
    });
  }
  return sentCount;
}
