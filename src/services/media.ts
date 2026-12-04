import { db, type MediaRow } from '../lib/db/schema';
import { createId } from '../lib/db/id';
import { downloadMediaFromRemote } from '../lib/sync/mediaSync';
import { digestMediaBlob } from '../lib/sync/syncCompare';
import { recordTombstone } from '../lib/sync/tombstones';
import type { User } from 'firebase/auth';

export async function saveImageBlob(blob: Blob): Promise<string> {
  const id = createId();
  const now = Temporal.Now.instant().epochMilliseconds;
  const digest = await digestMediaBlob(blob);
  const row = {
    id,
    blob,
    mimeType: blob.type || 'image/png',
    updatedAt: now,
    digest,
  };
  await db.media.put(row);
  return id;
}

/** Remove an image's blob locally and mark it for removal on the next sync. */
export async function deleteImageBlob(mediaId: string): Promise<void> {
  await recordTombstone('media', mediaId);
  await db.media.delete(mediaId);
}

/** Ensure image bytes exist in IndexedDB; download from Storage when missing. */
export async function ensureMediaCached(
  mediaId: string,
  user: User | null,
): Promise<MediaRow | null> {
  const existing = await db.media.get(mediaId);
  if (existing?.blob && existing.blob.size > 0) return existing;

  if (!user) return existing ?? null;

  const blob = await downloadMediaFromRemote(user.uid, mediaId);
  if (!blob || blob.size === 0) return null;

  const row: MediaRow = {
    id: mediaId,
    blob,
    mimeType: existing?.mimeType ?? blob.type ?? 'image/jpeg',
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
