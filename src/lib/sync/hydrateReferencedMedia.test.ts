/**
 * @vitest-environment node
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

import { resetDatabase } from '../../test/db';
import { resetFakeBackend } from '../../test/fakeFirebase';
import { getFirebaseStorage, getFirestoreDb } from '../firebase';
import { applyBulkImport } from '../../services/bulkImport';
import { runFullSync } from './runSync';
import { hydrateReferencedMedia } from './mediaSync';
import { createEmptyFsrsCard, serializeFsrs } from '../srs/schedule';
import type { BulkImportPayload } from '../import/types';

const FAKE_USER = {
  uid: 'hydrate-bulk-uid',
} as unknown as import('firebase/auth').User;

function deckWithImages(count: number): BulkImportPayload {
  const now = Temporal.Now.instant().epochMilliseconds;
  const fsrsCard = createEmptyFsrsCard();
  const ids = Array.from({ length: count }, (_, i) => `media-${i}`);
  return {
    deck: { id: 'deck-H', name: 'Hydrate deck', updatedAt: now },
    cards: ids.map((mediaId, i) => ({
      id: `card-${i}`,
      deckId: 'deck-H',
      kind: 'vocabulary' as const,
      updatedAt: now,
      content: {
        wordJa: `word${i}`,
        reading: 'よみ',
        definitionsEn: ['def'],
        images: [mediaId],
        exampleSentences: [],
      },
    })),
    scheduling: ids.map((_, i) => ({
      id: `card-${i}:vocab_oral_en`,
      cardId: `card-${i}`,
      modeId: 'vocab_oral_en' as const,
      fsrs: serializeFsrs(fsrsCard),
      due: fsrsCard.due.getTime(),
      updatedAt: now,
    })),
    media: ids.map((mediaId, i) => ({
      id: mediaId,
      mimeType: 'image/png',
      bytes: new Uint8Array([i, i + 1, i + 2]),
    })),
  };
}

describe('hydrateReferencedMedia', () => {
  beforeEach(async () => {
    resetFakeBackend();
    await resetDatabase();
  });

  it('reports every image as already local once a sync has stored them', async () => {
    const fs = getFirestoreDb()!;
    const storage = getFirebaseStorage()!;

    await applyBulkImport(deckWithImages(20), FAKE_USER);
    await runFullSync({
      fs,
      storage,
      uid: FAKE_USER.uid,
      onConflict: async () => 'local',
    });

    const result = await hydrateReferencedMedia(FAKE_USER.uid);

    expect(result).toEqual({
      total: 20,
      pulled: 0,
      alreadyLocal: 20,
      failed: 0,
    });
  });
});
