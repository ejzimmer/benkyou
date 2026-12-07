/**
 * @vitest-environment node
 *
 * Deletions travel between devices only as tombstones. A card that is merely
 * missing from the cloud (an empty or failed read, or a cloud copy wiped some
 * other way) must stay on the device and be uploaded again, never deleted.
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
import { resetFakeBackend, getFakeBackend } from '../../test/fakeFirebase';
import { getFirebaseStorage, getFirestoreDb } from '../firebase';
import { applyBulkImport } from '../../services/bulkImport';
import { saveCard } from '../../services/cards';
import {
  deleteCardRemote,
  deleteSchedulingRemote,
  upsertTombstoneRemote,
} from './firestoreSync';
import { runFullSync, writeLastSyncedAt } from './runSync';
import { createEmptyFsrsCard, serializeFsrs } from '../srs/schedule';
import type { BulkImportPayload } from '../import/types';

const FAKE_USER = {
  uid: 'missing-uid',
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

const SCHEDULING_ID = 'card-X:vocab_oral_en';

function getRemoteDocs(collectionName: string) {
  return getFakeBackend().firestore.docs.get(
    `users/${FAKE_USER.uid}/${collectionName}`,
  );
}

async function syncAs(choice: 'local' | 'remote') {
  await runFullSync({
    fs: getFirestoreDb()!,
    storage: getFirebaseStorage()!,
    uid: FAKE_USER.uid,
    onConflict: async () => choice,
  });
}

/** One device imports the deck and syncs; a second device then pulls it. */
async function setUpTwoSyncedDevices() {
  await applyBulkImport(tinyDeckPayload(), FAKE_USER);
  writeLastSyncedAt(Temporal.Now.instant().epochMilliseconds);
  await syncAs('local');
  await resetDatabase();
  await syncAs('remote');
  await new Promise((r) => setTimeout(r, 5));
}

describe('runFullSync when a synced card is missing from the cloud', () => {
  beforeEach(async () => {
    resetFakeBackend();
    await resetDatabase();
  });

  it('keeps the card on the device and uploads it again', async () => {
    await setUpTwoSyncedDevices();
    expect(await db.cards.get('card-X'), 'card pulled down').toBeDefined();

    getFakeBackend().firestore.docs.clear();
    await syncAs('local');

    expect(await db.decks.get('deck-X'), 'deck on device').toBeDefined();
    expect(await db.cards.get('card-X'), 'card on device').toBeDefined();
    expect(
      await db.scheduling.get(SCHEDULING_ID),
      'scheduling on device',
    ).toBeDefined();
    expect(getRemoteDocs('decks')?.has('deck-X'), 'deck in cloud').toBe(true);
    expect(getRemoteDocs('cards')?.has('card-X'), 'card in cloud').toBe(true);
    expect(
      getRemoteDocs('scheduling')?.has(SCHEDULING_ID),
      'scheduling in cloud',
    ).toBe(true);
  });

  it('still removes a card another device deleted', async () => {
    await setUpTwoSyncedDevices();

    // What another device's sync uploads after deleteCard(): the tombstones,
    // with the documents themselves removed.
    const fs = getFirestoreDb()!;
    const deletedAt = Temporal.Now.instant().epochMilliseconds;
    for (const [entityType, entityId] of [
      ['card', 'card-X'],
      ['scheduling', SCHEDULING_ID],
    ] as const) {
      await upsertTombstoneRemote(fs, FAKE_USER.uid, {
        id: `${entityType}:${entityId}`,
        entityType,
        entityId,
        deletedAt,
      });
    }
    await deleteCardRemote(fs, FAKE_USER.uid, 'card-X');
    await deleteSchedulingRemote(fs, FAKE_USER.uid, SCHEDULING_ID);

    await syncAs('local');

    expect(await db.decks.get('deck-X'), 'deck on device').toBeDefined();
    expect(await db.cards.get('card-X'), 'card on device').toBeUndefined();
    expect(getRemoteDocs('cards')?.has('card-X'), 'card in cloud').toBe(false);
  });

  it("removes a review mode's schedule from the cloud once the card loses that mode", async () => {
    await setUpTwoSyncedDevices();
    const card = (await db.cards.get('card-X'))!;
    if (card.kind !== 'vocabulary') throw new Error('expected a word card');

    await saveCard({
      ...card,
      updatedAt: Temporal.Now.instant().epochMilliseconds,
      content: { ...card.content, definitionsEn: [] },
    });
    await syncAs('local');

    expect(getRemoteDocs('cards')?.has('card-X'), 'card in cloud').toBe(true);
    expect(
      getRemoteDocs('scheduling')?.has(SCHEDULING_ID),
      'meaning schedule in cloud',
    ).toBe(false);
  });
});
