/**
 * @vitest-environment node
 *
 * Once both sides agree on an image's content digest, a later sync moves no
 * bytes for it. A remote image with no stored digest is downloaded once so
 * its digest can be written back.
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
import { getFakeBackend, resetFakeBackend } from '../../test/fakeFirebase';
import { getFirebaseStorage, getFirestoreDb } from '../firebase';
import { applyBulkImport } from '../../services/bulkImport';
import { runFullSync } from './runSync';
import { createEmptyFsrsCard, serializeFsrs } from '../srs/schedule';
import type { BulkImportPayload } from '../import/types';

const FAKE_USER = {
  uid: 'media-skip-uid',
} as unknown as import('firebase/auth').User;

function deckWithImagePayload(): BulkImportPayload {
  const now = Temporal.Now.instant().epochMilliseconds;
  const fsrsCard = createEmptyFsrsCard();
  return {
    deck: { id: 'deck-M', name: 'Media deck', updatedAt: now },
    cards: [
      {
        id: 'card-M',
        deckId: 'deck-M',
        kind: 'vocabulary',
        updatedAt: now,
        content: {
          wordJa: '猫',
          reading: 'ねこ',
          definitionsEn: ['cat'],
          images: ['media-M'],
          exampleSentences: [],
        },
      },
    ],
    scheduling: [
      {
        id: 'card-M:vocab_oral_en',
        cardId: 'card-M',
        modeId: 'vocab_oral_en',
        fsrs: serializeFsrs(fsrsCard),
        due: fsrsCard.due.getTime(),
        updatedAt: now,
      },
    ],
    media: [
      {
        id: 'media-M',
        mimeType: 'image/png',
        bytes: new Uint8Array([1, 2, 3, 4, 5]),
      },
    ],
  };
}

describe('runFullSync with unchanged images', () => {
  beforeEach(async () => {
    resetFakeBackend();
    await resetDatabase();
  });

  it('moves zero bytes for an image on a second sync once digests match', async () => {
    const fs = getFirestoreDb()!;
    const storage = getFirebaseStorage()!;
    const backend = getFakeBackend();

    await applyBulkImport(deckWithImagePayload(), FAKE_USER);

    await runFullSync({
      fs,
      storage,
      uid: FAKE_USER.uid,
      onConflict: async () => 'local',
    });

    // The remote metadata doc now carries a content digest.
    const metaColl = backend.firestore.docs.get(`users/${FAKE_USER.uid}/media`);
    const meta = metaColl?.get('media-M') as { digest?: string } | undefined;
    expect(meta?.digest).toBeTruthy();

    backend.storage.uploads.length = 0;
    backend.storage.downloads.length = 0;

    // Nothing changed locally or remotely — sync again.
    await runFullSync({
      fs,
      storage,
      uid: FAKE_USER.uid,
      onConflict: async () => 'local',
    });

    expect(backend.storage.downloads).toEqual([]);
    expect(backend.storage.uploads).toEqual([]);
  });

  it('backfills a missing remote digest, then moves no bytes next time', async () => {
    const fs = getFirestoreDb()!;
    const storage = getFirebaseStorage()!;
    const backend = getFakeBackend();

    await applyBulkImport(deckWithImagePayload(), FAKE_USER);

    // Simulate a pre-existing remote metadata doc with no digest field, as
    // if it were written before this feature shipped.
    const metaColl = backend.firestore.docs.get(`users/${FAKE_USER.uid}/media`);
    expect(metaColl).toBeDefined();
    const existing = metaColl!.get('media-M') as Record<string, unknown>;
    metaColl!.set('media-M', {
      id: existing.id,
      mimeType: existing.mimeType,
      updatedAt: existing.updatedAt,
    });
    // Force the local row to look unhashed too, and pretend this is a
    // second device that only knows about the metadata, not the blob.
    await db.media.update('media-M', { digest: undefined });

    await runFullSync({
      fs,
      storage,
      uid: FAKE_USER.uid,
      onConflict: async () => 'local',
    });

    expect(backend.storage.downloads.length).toBeGreaterThan(0);
    const backfilled = metaColl!.get('media-M') as { digest?: string };
    expect(backfilled.digest).toBeTruthy();

    backend.storage.uploads.length = 0;
    backend.storage.downloads.length = 0;

    await runFullSync({
      fs,
      storage,
      uid: FAKE_USER.uid,
      onConflict: async () => 'local',
    });

    expect(backend.storage.downloads).toEqual([]);
    expect(backend.storage.uploads).toEqual([]);
  });
});
