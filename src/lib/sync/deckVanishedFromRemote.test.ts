/**
 * @vitest-environment node
 *
 * `deleteDeck()` removes the remote deck documents straight away, but its
 * tombstones only reach Firestore on the next push. A second device that
 * syncs in that gap sees the deck vanish with no tombstone. If it already
 * had the deck as of its last sync, it should delete its local copy rather
 * than upload it again.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/firestore', async () => {
  const mod = await import('../../test/fakeFirebase');
  return {
    collection: mod.fakeCollection,
    doc: mod.fakeDoc,
    getDocs: mod.fakeGetDocs,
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
import { resetFakeBackend, getFakeBackend } from '../../test/fakeFirebase';
import { getFirebaseStorage, getFirestoreDb } from '../firebase';
import { applyBulkImport } from '../../services/bulkImport';
import {
  deleteDeckRemote,
  deleteCardRemote,
  deleteSchedulingRemote,
} from './firestoreSync';
import { runFullSync, writeLastSyncedAt } from './runSync';
import { createEmptyFsrsCard, serializeFsrs } from '../srs/schedule';
import type { BulkImportPayload } from '../import/types';

const FAKE_USER = {
  uid: 'vanish-uid',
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

describe('runFullSync when another device deleted a deck without pushing its tombstones', () => {
  beforeEach(async () => {
    resetFakeBackend();
    await resetDatabase();
  });

  it('deletes the local copy and leaves the deck gone from Firestore', async () => {
    const fs = getFirestoreDb()!;
    const storage = getFirebaseStorage()!;

    // --- Device A: import + sync → Firestore has deck-X + card-X + scheduling.
    await applyBulkImport(tinyDeckPayload(), FAKE_USER);
    writeLastSyncedAt(Temporal.Now.instant().epochMilliseconds);
    await runFullSync({
      fs,
      storage,
      uid: FAKE_USER.uid,
      onConflict: async () => 'local',
    });

    // --- Device B: fresh local DB, syncs and pulls the deck down.
    await resetDatabase();
    await runFullSync({
      fs,
      storage,
      uid: FAKE_USER.uid,
      onConflict: async () => 'remote',
    });
    expect(
      await db.decks.get('deck-X'),
      'deck pulled to device B',
    ).toBeDefined();

    await new Promise((r) => setTimeout(r, 5));

    // --- Some other device deletes the deck: its direct remote deletes have
    // landed, but its tombstone push (debounced) has not reached Firestore
    // yet — so there is no remote tombstone for deck-X/card-X/scheduling.
    await deleteDeckRemote(fs, FAKE_USER.uid, 'deck-X');
    await deleteCardRemote(fs, FAKE_USER.uid, 'card-X');
    await deleteSchedulingRemote(fs, FAKE_USER.uid, 'card-X:vocab_oral_en');

    // --- Device B syncs again, still holding its local copy of deck-X.
    await runFullSync({
      fs,
      storage,
      uid: FAKE_USER.uid,
      onConflict: async () => 'local',
    });

    expect(await db.decks.get('deck-X'), 'deck on device B').toBeUndefined();
    expect(await db.cards.get('card-X'), 'card on device B').toBeUndefined();
    expect(
      await db.scheduling.get('card-X:vocab_oral_en'),
      'scheduling on device B',
    ).toBeUndefined();

    // Critically: device B must not have re-uploaded its stale copy back to
    // Firestore during this same sync's pushLocalToRemote step.
    const remoteDecks = getFakeBackend().firestore.docs.get(
      `users/${FAKE_USER.uid}/decks`,
    );
    expect(remoteDecks?.has('deck-X'), 'deck resurrected in Firestore').toBe(
      false,
    );
  });
});
