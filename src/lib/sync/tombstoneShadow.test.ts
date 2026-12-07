/**
 * @vitest-environment node
 *
 * Device A imports deck D, syncs, deletes it, then re-imports the same .apkg.
 * Anki ids are deterministic, so the new deck shares ids with the old
 * tombstones, and Firestore ends up holding both. A fresh device B syncing
 * should still end up with the deck, its cards and their scheduling.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/firestore', async () => {
  const mod = await import('../../test/fakeFirebase');
  return {
    collection: mod.fakeCollection,
    doc: mod.fakeDoc,
    getDocs: mod.fakeGetDocs,
    getDocsFromServer: mod.fakeGetDocs,
    query: mod.fakeQuery,
    where: mod.fakeWhere,
    limit: mod.fakeLimit,
    getCountFromServer: mod.fakeGetCountFromServer,
    setDoc: mod.fakeSetDoc,
    deleteDoc: mod.fakeDeleteDoc,
    writeBatch: mod.fakeWriteBatch,
  };
});

vi.mock('firebase/storage', async () => {
  const mod = await import('../../test/fakeFirebase');
  return {
    ref: mod.fakeRef,
    uploadBytes: mod.fakeUploadBytes,
    getBlob: mod.fakeGetBlob,
    getBytes: mod.fakeGetBytes,
    deleteObject: mod.fakeDeleteObject,
  };
});

vi.mock('../firebase', () => {
  const sentinelFs = { __fakeFirestore: true };
  const sentinelStorage = { __fakeStorage: true };
  return {
    isFirebaseConfigured: () => true,
    getFirebaseApp: () => ({}),
    getFirestoreDb: () => sentinelFs,
    getFirebaseStorage: () => sentinelStorage,
    warmFirebaseClients: () => {},
  };
});

import { db } from '../db/schema';
import { resetDatabase } from '../../test/db';
import { resetFakeBackend } from '../../test/fakeFirebase';
import { getFirebaseStorage, getFirestoreDb } from '../firebase';
import { applyBulkImport } from '../../services/bulkImport';
import { deleteDeck } from '../../services/decks';
import { runFullSync, writeLastSyncedAt } from './runSync';
import { createEmptyFsrsCard, serializeFsrs } from '../srs/schedule';
import type { BulkImportPayload } from '../import/types';

const FAKE_USER = {
  uid: 'tomb-shadow-uid',
} as unknown as import('firebase/auth').User;

function tinyDeckPayload(): BulkImportPayload {
  const now = Temporal.Now.instant().epochMilliseconds;
  const fsrsCard = createEmptyFsrsCard();
  return {
    deck: { id: 'deck-X', name: 'Test deck', updatedAt: now },
    cards: [
      {
        id: 'card-X',
        deckId: 'deck-X',
        kind: 'vocabulary',
        updatedAt: now,
        content: {
          wordJa: '猫',
          reading: 'ねこ',
          definitionsEn: ['cat'],
          images: [],
          exampleSentences: [],
        },
      },
    ],
    scheduling: [
      {
        id: 'card-X:vocab_oral_en',
        cardId: 'card-X',
        modeId: 'vocab_oral_en',
        fsrs: serializeFsrs(fsrsCard),
        due: fsrsCard.due.getTime(),
        updatedAt: now,
      },
    ],
    media: [],
  };
}

describe('runFullSync on a fresh device after a deck was deleted and re-imported', () => {
  beforeEach(async () => {
    resetFakeBackend();
    await resetDatabase();
  });

  it('pulls the deck and its cards despite the old tombstones', async () => {
    const fs = getFirestoreDb()!;
    const storage = getFirebaseStorage()!;

    // --- Device A: import, sync, delete, re-import, sync ---
    await applyBulkImport(tinyDeckPayload(), FAKE_USER);
    writeLastSyncedAt(Temporal.Now.instant().epochMilliseconds);

    // Pretend a small amount of time elapsed before deletion / re-import.
    await new Promise((r) => setTimeout(r, 5));
    await deleteDeck('deck-X');

    await new Promise((r) => setTimeout(r, 5));
    await applyBulkImport(tinyDeckPayload(), FAKE_USER);

    // Mirror what the live app does after import: a full sync push of
    // local state to Firestore (this is what would happen on the next
    // sign-in / visibility flip / manual "Sync now").
    await runFullSync({
      fs,
      storage,
      uid: FAKE_USER.uid,
      onConflict: async () => 'local',
    });

    // --- Device B: fresh local DB, full sync ---
    await resetDatabase();
    await runFullSync({
      fs,
      storage,
      uid: FAKE_USER.uid,
      onConflict: async () => 'remote',
    });

    expect(await db.decks.get('deck-X'), 'deck on device B').toBeDefined();
    expect(await db.cards.get('card-X'), 'card on device B').toBeDefined();
    expect(
      await db.scheduling.get('card-X:vocab_oral_en'),
      'scheduling on device B',
    ).toBeDefined();
  });
});
