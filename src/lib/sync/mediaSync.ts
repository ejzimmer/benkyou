import {
  deleteObject,
  getBlob,
  getBytes,
  ref,
  uploadBytes,
  type FirebaseStorage,
} from 'firebase/storage';
import type { Card } from '../../domain/types';
import type { MediaRow } from '../db/schema';
import { db } from '../db/schema';
import { getFirebaseStorage, getFirestoreDb } from '../firebase';
import { upsertMediaMetaRemote } from './firestoreSync';
import { syncLog } from './syncLog';
import { withStorageTimeout } from './storageTimeout';
import { digestMediaBlob } from './syncCompare';
import { runWithConcurrency } from './runWithConcurrency';
import type { RemoteMediaMeta, StepProgressListener } from './syncTypes';

/** Backfills and caches `row.digest` (SHA-256 of the blob) when missing. */
export async function ensureMediaDigest(row: MediaRow): Promise<MediaRow> {
  if (row.digest) return row;
  const digest = await digestMediaBlob(row.blob);
  const withDigest = { ...row, digest };
  await db.media.put(withDigest);
  return withDigest;
}

function isLikelyStorageCorsError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('cors') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror')
  );
}

export function buildMediaStoragePath(uid: string, mediaId: string): string {
  return `users/${uid}/media/${mediaId}`;
}

export async function uploadMediaBlob(
  storage: FirebaseStorage,
  uid: string,
  row: MediaRow,
): Promise<void> {
  const path = buildMediaStoragePath(uid, row.id);
  await withStorageTimeout(`upload ${row.id}`, () =>
    uploadBytes(ref(storage, path), row.blob, {
      contentType: row.mimeType,
    }),
  );
}

export async function downloadMediaBlob(
  storage: FirebaseStorage,
  uid: string,
  meta: RemoteMediaMeta,
): Promise<MediaRow> {
  const path = buildMediaStoragePath(uid, meta.id);
  const blob = await withStorageTimeout(`download ${meta.id}`, () =>
    getBlob(ref(storage, path)),
  );
  return {
    id: meta.id,
    blob,
    mimeType: meta.mimeType,
    updatedAt: meta.updatedAt,
  };
}

export function isStorageObjectNotFound(error: unknown): boolean {
  if (typeof error === 'object' && error !== null) {
    const code =
      'code' in error ? String((error as { code: string }).code) : '';
    if (code === 'storage/object-not-found' || code === 'storage/not-found') {
      return true;
    }
    if ('status_' in error && (error as { status_: number }).status_ === 404) {
      return true;
    }
    if (
      'serverResponse' in error &&
      typeof (error as { serverResponse: unknown }).serverResponse ===
        'object' &&
      (error as { serverResponse: { status?: number } }).serverResponse
        ?.status === 404
    ) {
      return true;
    }
  }
  if (error instanceof Error) {
    return /object-not-found|not-found|404/i.test(error.message);
  }
  return false;
}

/** Deletes the Storage blob; missing objects are treated as success. */
export async function deleteMediaBlob(
  storage: FirebaseStorage,
  uid: string,
  mediaId: string,
): Promise<void> {
  try {
    await deleteObject(ref(storage, buildMediaStoragePath(uid, mediaId)));
  } catch (e) {
    if (isStorageObjectNotFound(e)) return;
    throw e;
  }
}

export function getMediaPreviewUrl(row: MediaRow): string {
  return URL.createObjectURL(row.blob);
}

/** Used by Anki / bulk import after local save */
export function collectMediaIdsFromCards(cards: Card[]): string[] {
  const ids = new Set<string>();
  for (const card of cards) {
    for (const id of card.content.images) ids.add(id);
  }
  return [...ids];
}

export async function uploadMediaToRemote(
  uid: string,
  mediaId: string,
  blob: Blob,
): Promise<void> {
  const storage = getFirebaseStorage();
  if (!storage) return;
  await withStorageTimeout(`upload ${mediaId}`, () =>
    uploadBytes(ref(storage, buildMediaStoragePath(uid, mediaId)), blob, {
      contentType: blob.type || 'application/octet-stream',
    }),
  );
}

export async function downloadMediaFromRemote(
  uid: string,
  mediaId: string,
): Promise<Blob | null> {
  const storage = getFirebaseStorage();
  if (!storage) return null;
  try {
    const bytes = await withStorageTimeout(`download ${mediaId}`, () =>
      getBytes(ref(storage, buildMediaStoragePath(uid, mediaId))),
    );
    const row = await db.media.get(mediaId);
    const mimeType = row?.mimeType ?? 'application/octet-stream';
    return new Blob([bytes], { type: mimeType });
  } catch (e) {
    if (isLikelyStorageCorsError(e)) {
      syncLog(
        'Storage download blocked by CORS — apply storage.cors.json to your bucket (see docs/FIREBASE.md)',
        { mediaId },
      );
    }
    return null;
  }
}

export async function pushLocalMediaToRemote(
  uid: string,
  cards: Card[],
  onProgress?: (current: number, total: number) => void,
): Promise<void> {
  const storage = getFirebaseStorage();
  if (!storage) return;
  const fs = getFirestoreDb();
  const ids = collectMediaIdsFromCards(cards);
  onProgress?.(0, ids.length);
  let current = 0;
  for (const mediaId of ids) {
    const row = await db.media.get(mediaId);
    if (!row) {
      current += 1;
      onProgress?.(current, ids.length);
      continue;
    }
    const withDigest = await ensureMediaDigest(row);
    await uploadMediaBlob(storage, uid, withDigest);
    if (fs) await upsertMediaMetaRemote(fs, uid, withDigest);
    current += 1;
    onProgress?.(current, ids.length);
  }
}

/**
 * Pull Storage blobs for every image id referenced by cards (for review UI).
 *
 * `syncMedia` (run just before this in `runFullSync`) already reconciles
 * every media id it knows about against Storage, so in the common case
 * (nothing changed) every referenced id is already local. Checking that
 * with one bulk `toArray()` — instead of an `await db.media.get(id)` per
 * id — avoids turning "start a review" into hundreds of sequential
 * IndexedDB round trips when nothing needs downloading. Only ids that
 * turn out to be missing pay for an actual (concurrent) Storage fetch.
 */
export async function hydrateReferencedMedia(
  uid: string,
  onProgress?: StepProgressListener,
): Promise<{
  total: number;
  pulled: number;
  alreadyLocal: number;
  failed: number;
}> {
  const cards = await db.cards.toArray();
  const ids = new Set<string>();
  for (const card of cards) {
    for (const id of card.content.images) ids.add(id);
  }

  const localById = new Map((await db.media.toArray()).map((m) => [m.id, m]));

  const total = ids.size;
  const missing = [...ids].filter((id) => {
    const local = localById.get(id);
    return !local?.blob || local.blob.size === 0;
  });
  const alreadyLocal = total - missing.length;

  let pulled = 0;
  let failed = 0;

  if (missing.length > 0) onProgress?.(0, missing.length);
  await runWithConcurrency(missing, 4, async (id) => {
    try {
      const local = localById.get(id);
      const blob = await downloadMediaFromRemote(uid, id);
      if (!blob || blob.size === 0) {
        failed++;
      } else {
        await db.media.put({
          id,
          blob,
          mimeType: local?.mimeType ?? blob.type ?? 'image/jpeg',
          updatedAt: Temporal.Now.instant().epochMilliseconds,
        });
        pulled++;
      }
    } catch {
      failed++;
    }
    onProgress?.(pulled + failed, missing.length);
  });

  return { total, pulled, alreadyLocal, failed };
}

export async function pullRemoteMediaToLocal(
  uid: string,
  cards: Card[],
): Promise<void> {
  const storage = getFirebaseStorage();
  if (!storage) return;
  const ids = collectMediaIdsFromCards(cards);
  const now = Temporal.Now.instant().epochMilliseconds;
  for (const mediaId of ids) {
    const local = await db.media.get(mediaId);
    if (local) continue;
    const blob = await downloadMediaFromRemote(uid, mediaId);
    if (!blob) continue;
    await db.media.put({
      id: mediaId,
      blob,
      mimeType: blob.type || 'application/octet-stream',
      updatedAt: now,
    });
  }
}
