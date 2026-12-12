import type { Card } from '../../domain/types';
import type { BenkyouDB, SchedulingRow, WritingEntryRow } from '../db/schema';
import { compareJsonStably } from './firestoreData';
import {
  buildQueuedChangeKey,
  type CardSyncHandlers,
  type IncomingChange,
  type QueuedChange,
  type SyncedCollection,
  type SyncedDocument,
} from './cardSyncTypes';
import { describeCardForLog, logCardSync } from './logCardSync';
import { announceQueuedChanges, queueChanges } from './queuedChanges';
import { isKnownVersion, rememberSyncedVersions } from './syncedVersions';

const APPLY_BATCH_SIZE = 100;

export const DELETIONS_NEEDING_CONFIRMATION = 20;

type CardConflict = { local: Card; remote: Card; queued: QueuedChange };

type WritingConflict = {
  local: WritingEntryRow;
  remote: WritingEntryRow;
  queued: QueuedChange;
};

type Conflicts = { cards: CardConflict[]; writing: WritingConflict[] };

type ApplyCounts = { saved: number; deleted: number; keptLocal: number };

type BatchContext = {
  database: BenkyouDB;
  counts: ApplyCounts;
  conflicts: Conflicts;
  deletedWords: string[];
  queuedByKey: Map<string, QueuedChange>;
};

function findLaterReview(
  local: SchedulingRow,
  remote: SchedulingRow,
): 'local' | 'remote' {
  const localReview = local.fsrs.last_review ?? 0;
  const remoteReview = remote.fsrs.last_review ?? 0;
  if (localReview !== remoteReview) {
    return remoteReview > localReview ? 'remote' : 'local';
  }
  return remote.updatedAt > local.updatedAt ? 'remote' : 'local';
}

function findQueued(
  context: BatchContext,
  collection: SyncedCollection,
  docId: string,
): QueuedChange | undefined {
  return context.queuedByKey.get(buildQueuedChangeKey(collection, docId));
}

function isQueuedSave(queued: QueuedChange | undefined): boolean {
  return queued !== undefined && !queued.deleted;
}

async function listCardsAboutToBeDeleted(
  database: BenkyouDB,
  changes: IncomingChange[],
): Promise<Card[]> {
  const cardIds = changes
    .filter((change) => change.collection === 'cards' && change.deleted)
    .map((change) => change.docId);
  const queued = await database.queuedChanges.bulkGet(
    cardIds.map((cardId) => buildQueuedChangeKey('cards', cardId)),
  );
  const cards = await database.cards.bulkGet(cardIds);
  return cards.filter(
    (card, index): card is Card => !!card && !isQueuedSave(queued[index]),
  );
}

/** Queues the cards and their schedules to be sent again, which undeletes
 *  them in the cloud, and keeps them here. */
async function keepCardsDeletedElsewhere(
  database: BenkyouDB,
  cards: Card[],
): Promise<void> {
  const cardIds = cards.map((card) => card.id);
  await database.transaction(
    'rw',
    database.scheduling,
    database.queuedChanges,
    async () => {
      const rowIds = await database.scheduling
        .where('cardId')
        .anyOf(cardIds)
        .primaryKeys();
      await queueChanges(database, 'cards', cardIds, false);
      await queueChanges(database, 'scheduling', rowIds, false);
    },
  );
  announceQueuedChanges();
}

async function applyCardDeletion(context: BatchContext, cardId: string) {
  const { database, counts } = context;
  if (isQueuedSave(findQueued(context, 'cards', cardId))) {
    counts.keptLocal++;
    return;
  }
  const card = await database.cards.get(cardId);
  if (!card) return;
  context.deletedWords.push(describeCardForLog(card));
  await database.cards.delete(cardId);
  await database.scheduling.where('cardId').equals(cardId).delete();
  counts.deleted++;
}

async function applySchedulingDeletion(context: BatchContext, rowId: string) {
  const { database, counts } = context;
  const local = await database.scheduling.get(rowId);
  if (!local) return;
  if (isQueuedSave(findQueued(context, 'scheduling', rowId))) {
    counts.keptLocal++;
    return;
  }
  const cardKept =
    isQueuedSave(findQueued(context, 'cards', local.cardId)) ||
    isQueuedSave(
      await database.queuedChanges.get(
        buildQueuedChangeKey('cards', local.cardId),
      ),
    );
  if (cardKept) {
    await queueChanges(database, 'scheduling', [rowId], false);
    counts.keptLocal++;
    return;
  }
  await database.scheduling.delete(rowId);
  counts.deleted++;
}

async function loadLocalDocument(
  database: BenkyouDB,
  collection: SyncedCollection,
  docId: string,
): Promise<SyncedDocument | undefined> {
  if (collection === 'cards') return database.cards.get(docId);
  if (collection === 'writing') return database.writingEntries.get(docId);
  return database.scheduling.get(docId);
}

async function saveRemoteVersion(
  context: BatchContext,
  collection: SyncedCollection,
  remote: SyncedDocument,
  queued: QueuedChange | undefined,
) {
  const { database } = context;
  if (collection === 'cards') {
    const card = remote as Card;
    await database.cards.put(card);
    await database.missingImages.bulkDelete(card.content.images);
  } else if (collection === 'writing') {
    await database.writingEntries.put(remote as WritingEntryRow);
  } else {
    await database.scheduling.put(remote as SchedulingRow);
  }
  if (queued) await database.queuedChanges.delete(queued.key);
  await rememberSyncedVersions(database, collection, [remote]);
  context.counts.saved++;
}

async function applySave(
  context: BatchContext,
  change: IncomingChange & { data: SyncedDocument },
) {
  const { database, counts } = context;
  const { collection, data: remote } = change;
  const queued = findQueued(context, collection, change.docId);
  if (queued?.deleted) {
    counts.keptLocal++;
    return;
  }
  const local = await loadLocalDocument(database, collection, change.docId);
  if (local && compareJsonStably(local, remote)) {
    if (queued) await database.queuedChanges.delete(queued.key);
    await rememberSyncedVersions(database, collection, [remote]);
    return;
  }
  if (!queued || !local) {
    await saveRemoteVersion(context, collection, remote, queued);
    return;
  }
  if (await isKnownVersion(database, collection, remote)) {
    counts.keptLocal++;
    return;
  }
  if (collection === 'cards') {
    context.conflicts.cards.push({
      local: local as Card,
      remote: remote as Card,
      queued,
    });
    return;
  }
  if (collection === 'writing') {
    context.conflicts.writing.push({
      local: local as WritingEntryRow,
      remote: remote as WritingEntryRow,
      queued,
    });
    return;
  }
  if (
    findLaterReview(local as SchedulingRow, remote as SchedulingRow) ===
    'remote'
  ) {
    await saveRemoteVersion(context, collection, remote, queued);
  } else {
    counts.keptLocal++;
  }
}

async function applyChangeBatch(
  database: BenkyouDB,
  changes: IncomingChange[],
  counts: ApplyCounts,
  deletedWords: string[],
): Promise<Conflicts> {
  const conflicts: Conflicts = { cards: [], writing: [] };
  await database.transaction(
    'rw',
    [
      database.cards,
      database.scheduling,
      database.writingEntries,
      database.queuedChanges,
      database.syncedVersions,
      database.missingImages,
    ],
    async () => {
      conflicts.cards.length = 0;
      conflicts.writing.length = 0;
      const queued = await database.queuedChanges.bulkGet(
        changes.map((change) =>
          buildQueuedChangeKey(change.collection, change.docId),
        ),
      );
      const context: BatchContext = {
        database,
        counts,
        conflicts,
        deletedWords,
        queuedByKey: new Map(
          queued.flatMap((change) => (change ? [[change.key, change]] : [])),
        ),
      };
      for (const change of changes) {
        if (change.deleted || !change.data) {
          if (change.collection === 'writing') continue;
          if (change.collection === 'cards') {
            await applyCardDeletion(context, change.docId);
          } else {
            await applySchedulingDeletion(context, change.docId);
          }
        } else {
          await applySave(context, { ...change, data: change.data });
        }
      }
    },
  );
  return conflicts;
}

async function settleCardConflict(
  database: BenkyouDB,
  conflict: CardConflict,
  handlers: CardSyncHandlers,
  counts: ApplyCounts,
): Promise<void> {
  const choice = await handlers.chooseCardVersion(
    conflict.local,
    conflict.remote,
  );
  await database.transaction(
    'rw',
    [database.cards, database.queuedChanges, database.syncedVersions],
    async () => {
      await rememberSyncedVersions(database, 'cards', [conflict.remote]);
      if (choice === 'local') {
        counts.keptLocal++;
        return;
      }
      const queued = await database.queuedChanges.get(conflict.queued.key);
      if (queued?.version !== conflict.queued.version) return;
      await database.cards.put(conflict.remote);
      await database.queuedChanges.delete(queued.key);
      counts.saved++;
    },
  );
}

/** Keeps the chosen version's text, with the most time either device
 *  recorded, so choosing never loses minutes written. The merged entry is
 *  sent back unless it's exactly the cloud's. */
async function settleWritingConflict(
  database: BenkyouDB,
  conflict: WritingConflict,
  handlers: CardSyncHandlers,
  counts: ApplyCounts,
): Promise<void> {
  const choice = await handlers.chooseWritingVersion(
    conflict.local,
    conflict.remote,
  );
  await database.transaction(
    'rw',
    [database.writingEntries, database.queuedChanges, database.syncedVersions],
    async () => {
      await rememberSyncedVersions(database, 'writing', [conflict.remote]);
      const queued = await database.queuedChanges.get(conflict.queued.key);
      if (queued?.version !== conflict.queued.version) return;
      const current = await database.writingEntries.get(conflict.local.date);
      const chosen = choice === 'local' ? current : conflict.remote;
      if (!chosen) return;
      const merged = {
        ...chosen,
        secondsWritten: Math.max(
          current?.secondsWritten ?? 0,
          conflict.remote.secondsWritten,
        ),
      };
      await database.writingEntries.put(merged);
      if (compareJsonStably(merged, conflict.remote)) {
        await database.queuedChanges.delete(queued.key);
        counts.saved++;
      } else {
        counts.keptLocal++;
      }
    },
  );
}

/** Applies changes from the cloud to this device. A change queued on this
 *  device and not yet sent is never silently overwritten by a cloud version
 *  this device hasn't seen before. */
export async function applyRemoteChanges(
  database: BenkyouDB,
  changes: IncomingChange[],
  handlers: CardSyncHandlers,
): Promise<ApplyCounts> {
  const cardsToDelete = await listCardsAboutToBeDeleted(database, changes);
  const manyDeletions = cardsToDelete.length > DELETIONS_NEEDING_CONFIRMATION;
  if (manyDeletions && !(await handlers.confirmDeletions(cardsToDelete))) {
    logCardSync('kept cards deleted elsewhere', {
      count: cardsToDelete.length,
    });
    await keepCardsDeletedElsewhere(database, cardsToDelete);
  }

  const counts: ApplyCounts = { saved: 0, deleted: 0, keptLocal: 0 };
  const deletedWords: string[] = [];
  for (let start = 0; start < changes.length; start += APPLY_BATCH_SIZE) {
    const batch = changes.slice(start, start + APPLY_BATCH_SIZE);
    const conflicts = await applyChangeBatch(
      database,
      batch,
      counts,
      deletedWords,
    );
    for (const conflict of conflicts.cards) {
      await settleCardConflict(database, conflict, handlers, counts);
    }
    for (const conflict of conflicts.writing) {
      await settleWritingConflict(database, conflict, handlers, counts);
    }
  }
  if (deletedWords.length > 0) {
    logCardSync('deleted cards', { words: deletedWords });
  }
  return counts;
}
