import type { Card } from '../../domain/types';
import { db, type BenkyouDB, type SchedulingRow } from '../db/schema';
import { announceQueuedChanges, queueChanges } from './queuedChanges';

/** The app's own card and schedule changes go through these, so each one is
 *  queued for sync in the same transaction that saves it. */

export async function saveCardsForSync(
  cards: Card[],
  database: BenkyouDB = db,
): Promise<void> {
  await database.transaction(
    'rw',
    database.cards,
    database.queuedChanges,
    async () => {
      await database.cards.bulkPut(cards);
      await queueChanges(
        database,
        'cards',
        cards.map((card) => card.id),
        false,
      );
    },
  );
  announceQueuedChanges();
}

export async function saveSchedulingRowsForSync(
  rows: SchedulingRow[],
  database: BenkyouDB = db,
): Promise<void> {
  await database.transaction(
    'rw',
    database.scheduling,
    database.queuedChanges,
    async () => {
      await database.scheduling.bulkPut(rows);
      await queueChanges(
        database,
        'scheduling',
        rows.map((row) => row.id),
        false,
      );
    },
  );
  announceQueuedChanges();
}

export async function deleteSchedulingRowsForSync(
  rowIds: string[],
  database: BenkyouDB = db,
): Promise<void> {
  await database.transaction(
    'rw',
    database.scheduling,
    database.queuedChanges,
    async () => {
      await database.scheduling.bulkDelete(rowIds);
      await queueChanges(database, 'scheduling', rowIds, true);
    },
  );
  announceQueuedChanges();
}

export async function deleteCardForSync(
  cardId: string,
  database: BenkyouDB = db,
): Promise<void> {
  await database.transaction(
    'rw',
    database.cards,
    database.scheduling,
    database.queuedChanges,
    async () => {
      const rowIds = await database.scheduling
        .where('cardId')
        .equals(cardId)
        .primaryKeys();
      await database.scheduling.bulkDelete(rowIds);
      await queueChanges(database, 'scheduling', rowIds, true);
      await database.cards.delete(cardId);
      await queueChanges(database, 'cards', [cardId], true);
    },
  );
  announceQueuedChanges();
}
