import { db, type BenkyouDB, type MediaRow } from '../db/schema';
import { announceQueuedChanges } from './queuedChanges';

export async function saveImageForSync(
  image: MediaRow,
  database: BenkyouDB = db,
): Promise<void> {
  await database.transaction(
    'rw',
    database.media,
    database.queuedImageUploads,
    async () => {
      await database.media.put(image);
      await database.queuedImageUploads.put({
        mediaId: image.id,
        queuedAt: Temporal.Now.instant().epochMilliseconds,
      });
    },
  );
  announceQueuedChanges();
}

/** Removes the image from this device only. Its cloud copy stays, since a
 *  card on another device, or a deleted card, may still use it. */
export async function deleteImageOnDevice(
  mediaId: string,
  database: BenkyouDB = db,
): Promise<void> {
  await database.transaction(
    'rw',
    database.media,
    database.queuedImageUploads,
    async () => {
      await database.media.delete(mediaId);
      await database.queuedImageUploads.delete(mediaId);
    },
  );
}
