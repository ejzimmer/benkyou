import type { BenkyouDB } from '../db/schema';
import type { IncomingChange, SyncedCollection } from './cardSyncTypes';

/** Each catch-up re-reads this much before the newest change already seen.
 *  Firestore's reads are consistent, so this is only a margin for writes
 *  sharing a server time with that change. */
export const CURSOR_OVERLAP_MS = 1000;

export async function readCatchUpStart(
  database: BenkyouDB,
  collection: SyncedCollection,
): Promise<number> {
  const cursor = await database.cardSyncCursors.get(collection);
  return Math.max(0, (cursor?.changedAtMs ?? 0) - CURSOR_OVERLAP_MS);
}

export async function advanceCursor(
  database: BenkyouDB,
  collection: SyncedCollection,
  changes: IncomingChange[],
): Promise<void> {
  if (changes.length === 0) return;
  const newest = Math.max(...changes.map((change) => change.changedAtMs));
  await database.transaction('rw', database.cardSyncCursors, async () => {
    const cursor = await database.cardSyncCursors.get(collection);
    if (cursor && cursor.changedAtMs >= newest) return;
    await database.cardSyncCursors.put({ collection, changedAtMs: newest });
  });
}
