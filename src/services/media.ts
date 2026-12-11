import { db, type MediaRow } from '../lib/db/schema';
import { createId } from '../lib/db/id';
import {
  deleteImageOnDevice,
  saveImageForSync,
} from '../lib/cardSync/localImages';
import { createStorageCardImageRemote } from '../lib/cardSync/storageCardImageRemote';
import { getFirebaseStorage } from '../lib/firebase';
import type { User } from 'firebase/auth';

export async function saveImageBlob(blob: Blob): Promise<string> {
  const id = createId();
  const now = Temporal.Now.instant().epochMilliseconds;
  const row = {
    id,
    blob,
    mimeType: blob.type || 'image/png',
    updatedAt: now,
  };
  await saveImageForSync(row);
  return id;
}

export async function deleteImageBlob(mediaId: string): Promise<void> {
  await deleteImageOnDevice(mediaId);
}

/** Ensure image bytes exist in IndexedDB; download from Storage when missing. */
export async function ensureMediaCached(
  mediaId: string,
  user: User | null,
): Promise<MediaRow | null> {
  const existing = await db.media.get(mediaId);
  if (existing?.blob && existing.blob.size > 0) return existing;

  const storage = getFirebaseStorage();
  if (!user || !storage) return existing ?? null;

  const downloaded = await createStorageCardImageRemote(storage, user.uid)
    .downloadImage(mediaId)
    .catch(() => null);
  if (!downloaded || downloaded.blob.size === 0) return null;

  const row: MediaRow = {
    id: mediaId,
    blob: downloaded.blob,
    mimeType: existing?.mimeType ?? downloaded.mimeType,
    updatedAt: Temporal.Now.instant().epochMilliseconds,
  };
  await db.media.put(row);
  return row;
}

export async function getImageUrl(
  mediaId: string,
  user: User | null = null,
): Promise<string | null> {
  const row = await ensureMediaCached(mediaId, user);
  if (!row) return null;
  return URL.createObjectURL(row.blob);
}
