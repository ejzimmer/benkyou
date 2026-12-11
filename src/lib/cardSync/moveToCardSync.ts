import type { BenkyouDB } from '../db/schema';
import { announceQueuedChanges, queueChanges } from './queuedChanges';

const MOVED_KEY_PREFIX = 'benkyou.movedToCardSync.';
const QUEUE_BATCH_SIZE = 500;

export function hasMovedToCardSync(uid: string): boolean {
  return localStorage.getItem(MOVED_KEY_PREFIX + uid) === 'true';
}

export function markMovedToCardSync(uid: string): void {
  localStorage.setItem(MOVED_KEY_PREFIX + uid, 'true');
}

export type DeviceCardCounts = {
  cards: number;
  schedules: number;
  /** Schedules whose card no longer exists. They are not copied. */
  orphanSchedules: number;
};

async function listOrphanScheduleIds(database: BenkyouDB): Promise<string[]> {
  const cardIds = new Set(await database.cards.toCollection().primaryKeys());
  const schedules = await database.scheduling.toArray();
  return schedules
    .filter((row) => !cardIds.has(row.cardId))
    .map((row) => row.id);
}

export async function countCardsOnDevice(
  database: BenkyouDB,
): Promise<DeviceCardCounts> {
  const orphanSchedules = (await listOrphanScheduleIds(database)).length;
  return {
    cards: await database.cards.count(),
    schedules: (await database.scheduling.count()) - orphanSchedules,
    orphanSchedules,
  };
}

async function queueInBatches(
  database: BenkyouDB,
  collection: 'cards' | 'scheduling',
  docIds: string[],
) {
  for (let start = 0; start < docIds.length; start += QUEUE_BATCH_SIZE) {
    await database.transaction('rw', database.queuedChanges, () =>
      queueChanges(
        database,
        collection,
        docIds.slice(start, start + QUEUE_BATCH_SIZE),
        false,
      ),
    );
  }
}

/** Schedules whose card is gone are deleted instead of queued. */
export async function queueDeviceCardsForCloud(
  database: BenkyouDB,
): Promise<void> {
  await database.scheduling.bulkDelete(await listOrphanScheduleIds(database));
  await queueInBatches(
    database,
    'cards',
    await database.cards.toCollection().primaryKeys(),
  );
  await queueInBatches(
    database,
    'scheduling',
    await database.scheduling.toCollection().primaryKeys(),
  );
  announceQueuedChanges();
}

/** Images stay, so they aren't downloaded again. */
export async function clearCardsOnDevice(database: BenkyouDB): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.cards,
      database.scheduling,
      database.reviewUndo,
      database.queuedChanges,
      database.syncedVersions,
      database.cardSyncCursors,
      database.missingImages,
    ],
    async () => {
      await Promise.all([
        database.cards.clear(),
        database.scheduling.clear(),
        database.reviewUndo.clear(),
        database.queuedChanges.clear(),
        database.syncedVersions.clear(),
        database.cardSyncCursors.clear(),
        database.missingImages.clear(),
      ]);
    },
  );
}
