/**
 * @vitest-environment node
 *
 * runFullSync first checks, with a few small count/existence queries,
 * whether anything changed on either side since the last sync, and skips
 * the full download when nothing did.
 *
 * The check has to rule out every way either side could have moved, not
 * just a changed `updatedAt`. Deleting an entity removes its local row
 * immediately but only reaches Firestore on the next push, so a timestamp
 * check alone can't see an unpushed deletion.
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
import { deleteDeckRemote } from './firestoreSync';
import { runFullSync, writeLastSyncedAt } from './runSync';
import { clearSyncLog, getSyncLogEntries } from './syncLog';
import { LAST_FULL_SYNC_AT_KEY } from './syncTypes';
import { createEmptyFsrsCard, serializeFsrs } from '../srs/schedule';
import type { BulkImportPayload } from '../import/types';

const FAKE_USER = {
  uid: 'shortcircuit-uid',
} as unknown as import('firebase/auth').User;

function tinyDeckPayload(
  now = Temporal.Now.instant().epochMilliseconds,
): BulkImportPayload {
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

function ranFullPipeline(): boolean {
  return getSyncLogEntries().some(
    (e) => e.step === 'merge decks/cards/scheduling → start',
  );
}

function skippedAsNoOp(): boolean {
  return getSyncLogEntries().some(
    (e) => e.step === 'nothing changed on either side — skipping full sync',
  );
}

describe("runFullSync's no-op short-circuit", () => {
  beforeEach(async () => {
    resetFakeBackend();
    await resetDatabase();
  });

  describe('skips the full pipeline', () => {
    it('when nothing changed on either side', async () => {
      const fs = getFirestoreDb()!;
      const storage = getFirebaseStorage()!;

      await applyBulkImport(tinyDeckPayload(), FAKE_USER);
      writeLastSyncedAt(Temporal.Now.instant().epochMilliseconds);
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      clearSyncLog();
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      expect(skippedAsNoOp()).toBe(true);
      expect(ranFullPipeline()).toBe(false);
    });

    it('when remote has a media doc no local card references', async () => {
      // `syncMedia` only ever downloads media referenced by a local card (or
      // already local) — a media doc that's no longer referenced by any card
      // (e.g. after removing an image from a card elsewhere) legitimately
      // stays on remote, unfetched, until the next push sweeps it up. Remote
      // having *more* media docs than local believes exist is therefore a
      // normal, benign state, not a sign anything vanished — it must not
      // defeat the short-circuit and force a full resync on every load.
      const fs = getFirestoreDb()!;
      const storage = getFirebaseStorage()!;

      await applyBulkImport(tinyDeckPayload(), FAKE_USER);
      writeLastSyncedAt(Temporal.Now.instant().epochMilliseconds);
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      const mediaColl = getFakeBackend().firestore.docs.get(
        `users/${FAKE_USER.uid}/media`,
      );
      mediaColl?.set('orphan-media-id', {
        id: 'orphan-media-id',
        mimeType: 'image/png',
        updatedAt: Temporal.Now.instant().epochMilliseconds - 1000,
        digest: 'deadbeef',
      });

      clearSyncLog();
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      expect(skippedAsNoOp()).toBe(true);
      expect(ranFullPipeline()).toBe(false);
    });
  });

  describe('runs the full pipeline', () => {
    it('when another device changed something remotely', async () => {
      const fs = getFirestoreDb()!;
      const storage = getFirebaseStorage()!;

      await applyBulkImport(tinyDeckPayload(), FAKE_USER);
      writeLastSyncedAt(Temporal.Now.instant().epochMilliseconds);
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      const coll = getFakeBackend().firestore.docs.get(
        `users/${FAKE_USER.uid}/decks`,
      );
      const current = coll?.get('deck-X');
      coll?.set('deck-X', {
        ...(current as object),
        name: 'Renamed remotely',
        updatedAt: Temporal.Now.instant().epochMilliseconds + 500,
      });

      clearSyncLog();
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'remote',
      });

      expect(skippedAsNoOp()).toBe(false);
      expect(ranFullPipeline()).toBe(true);
      expect((await db.decks.get('deck-X'))?.name).toBe('Renamed remotely');
    });

    it('when this device has an unpushed local edit', async () => {
      const fs = getFirestoreDb()!;
      const storage = getFirebaseStorage()!;

      await applyBulkImport(tinyDeckPayload(), FAKE_USER);
      writeLastSyncedAt(Temporal.Now.instant().epochMilliseconds);
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      // A local-only edit that hasn't been pushed (e.g. the fire-and-forget
      // push never fired), made after lastSyncedAt.
      const local = await db.decks.get('deck-X');
      await db.decks.put({
        ...local!,
        name: 'Renamed locally',
        updatedAt: Temporal.Now.instant().epochMilliseconds + 500,
      });

      clearSyncLog();
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      expect(skippedAsNoOp()).toBe(false);
      expect(ranFullPipeline()).toBe(true);
      const remoteDeck = getFakeBackend()
        .firestore.docs.get(`users/${FAKE_USER.uid}/decks`)
        ?.get('deck-X') as { name: string } | undefined;
      expect(remoteDeck?.name).toBe('Renamed locally');
    });

    it('when a remote doc is gone before its tombstone is pushed', async () => {
      const fs = getFirestoreDb()!;
      const storage = getFirebaseStorage()!;

      await applyBulkImport(tinyDeckPayload(), FAKE_USER);
      writeLastSyncedAt(Temporal.Now.instant().epochMilliseconds);
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      // Simulates another device's deleteDeck(): the remote doc is gone, but
      // its tombstone hasn't reached Firestore yet (debounced up to 30s) — no
      // timestamp anywhere reflects this, only the missing document itself.
      await deleteDeckRemote(fs, FAKE_USER.uid, 'deck-X');

      clearSyncLog();
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      expect(skippedAsNoOp()).toBe(false);
      expect(ranFullPipeline()).toBe(true);
    });

    it('for a fresh local database, even with a stale lastSyncedAt marker', async () => {
      const fs = getFirestoreDb()!;
      const storage = getFirebaseStorage()!;

      await applyBulkImport(tinyDeckPayload(), FAKE_USER);
      writeLastSyncedAt(Temporal.Now.instant().epochMilliseconds);
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      // Local IndexedDB wiped (e.g. storage eviction) without the localStorage
      // lastSyncedAt marker also being cleared.
      await resetDatabase();

      clearSyncLog();
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'remote',
      });

      expect(skippedAsNoOp()).toBe(false);
      expect(ranFullPipeline()).toBe(true);
      expect(await db.decks.get('deck-X')).toBeDefined();
    });

    it('once the last full sync is too old, even though nothing looks changed', async () => {
      const fs = getFirestoreDb()!;
      const storage = getFirebaseStorage()!;

      // All entity timestamps predate lastSyncedAt (25 min ago vs. 20 min
      // ago), so the plain ">" timestamp/count checks alone would correctly
      // report "nothing changed" here — this isolates the periodic ceiling
      // as the only thing standing between this call and a wrongly-skipped
      // sync, distinct from a scenario the timestamp checks can already see.
      const staleNow =
        Temporal.Now.instant().epochMilliseconds - 25 * 60 * 1000;
      await applyBulkImport(tinyDeckPayload(staleNow), FAKE_USER);
      // Older than MAX_SHORT_CIRCUIT_INTERVAL_MS (15 minutes) relative to the
      // real current time — bounds how long a gap the cheap checks can't see
      // (e.g. a clock-skewed remote write) could go undetected.
      writeLastSyncedAt(
        Temporal.Now.instant().epochMilliseconds - 20 * 60 * 1000,
      );

      clearSyncLog();
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      expect(skippedAsNoOp()).toBe(false);
      expect(ranFullPipeline()).toBe(true);
    });

    it('when the change check throws', async () => {
      const fs = getFirestoreDb()!;
      const storage = getFirebaseStorage()!;

      await applyBulkImport(tinyDeckPayload(), FAKE_USER);
      writeLastSyncedAt(Temporal.Now.instant().epochMilliseconds);
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      const spy = vi
        .spyOn(db.decks, 'count')
        .mockRejectedValueOnce(new Error('boom'));

      try {
        clearSyncLog();
        await runFullSync({
          fs,
          storage,
          uid: FAKE_USER.uid,
          onConflict: async () => 'local',
        });

        expect(skippedAsNoOp()).toBe(false);
        expect(ranFullPipeline()).toBe(true);
      } finally {
        spy.mockRestore();
      }
    });
  });

  describe('repeated syncs', () => {
    it('still run the full pipeline once the last full sync is too old', async () => {
      // The ceiling exists to bound how long a gap the cheap checks can't see
      // could go undetected — but only if it's measured from when the full
      // pipeline last *actually* ran, not from `lastSyncedAt` (which advances
      // on every successful pass, including short-circuited ones). This
      // simulates a device that's been foregrounded a few times since its last
      // full sync — `lastSyncedAt` looks fresh, as a short-circuit would leave
      // it — but the full pipeline itself hasn't run in over 15 minutes.
      const fs = getFirestoreDb()!;
      const storage = getFirebaseStorage()!;

      await applyBulkImport(tinyDeckPayload(), FAKE_USER);
      writeLastSyncedAt(Temporal.Now.instant().epochMilliseconds);
      localStorage.setItem(
        LAST_FULL_SYNC_AT_KEY,
        String(Temporal.Now.instant().epochMilliseconds - 20 * 60 * 1000),
      );

      clearSyncLog();
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      expect(skippedAsNoOp()).toBe(false);
      expect(ranFullPipeline()).toBe(true);
    });
  });

  describe("when the skipped sync's media hydration fails", () => {
    it('still skips the full pipeline', async () => {
      const fs = getFirestoreDb()!;
      const storage = getFirebaseStorage()!;

      await applyBulkImport(tinyDeckPayload(), FAKE_USER);
      writeLastSyncedAt(Temporal.Now.instant().epochMilliseconds);
      await runFullSync({
        fs,
        storage,
        uid: FAKE_USER.uid,
        onConflict: async () => 'local',
      });

      const spy = vi
        .spyOn(db.cards, 'toArray')
        .mockRejectedValueOnce(new Error('boom'));

      try {
        clearSyncLog();
        await expect(
          runFullSync({
            fs,
            storage,
            uid: FAKE_USER.uid,
            onConflict: async () => 'local',
          }),
        ).rejects.toThrow('boom');

        // The "nothing changed" conclusion itself was reached and persisted
        // before hydration ran — only the unrelated media retry failed, so
        // this must not be misclassified as a pre-check failure that pays for
        // a full pipeline on top of it.
        expect(skippedAsNoOp()).toBe(true);
        expect(ranFullPipeline()).toBe(false);
      } finally {
        spy.mockRestore();
      }
    });
  });
});
