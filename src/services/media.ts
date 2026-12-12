import { db } from '../lib/db/schema';
import { createId } from '../lib/db/id';
import {
  deleteImageOnDevice,
  saveImageForSync,
} from '../lib/cardSync/localImages';
import { createStorageCardImageRemote } from '../lib/cardSync/storageCardImageRemote';
import { downloadCardImage } from '../lib/cardSync/transferCardImages';
import { logCardSync } from '../lib/cardSync/logCardSync';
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

export async function downloadImageNow(
  mediaId: string,
  user: User,
): Promise<'downloaded' | 'missing' | 'failed'> {
  const storage = getFirebaseStorage();
  if (!storage) return 'failed';
  try {
    return await downloadCardImage(
      db,
      createStorageCardImageRemote(storage, user.uid),
      mediaId,
    );
  } catch (error) {
    logCardSync('saving a downloaded image failed', {
      mediaId,
      error: String(error),
    });
    return 'failed';
  }
}
