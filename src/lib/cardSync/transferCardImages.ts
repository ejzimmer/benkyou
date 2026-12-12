import type { Card } from '../../domain/types';
import type { BenkyouDB } from '../db/schema';
import type { CardImageRemote } from './cardSyncTypes';
import { describeCardForLog, logCardSync } from './logCardSync';

const DOWNLOADS_AT_ONCE = 2;

/** How long an image the cloud didn't have is left before it's tried again,
 *  in case it was uploaded since. */
export const MISSING_IMAGE_RECHECK_MS = 7 * 24 * 60 * 60 * 1000;

export async function uploadQueuedImages(
  database: BenkyouDB,
  remote: CardImageRemote,
): Promise<number> {
  const queued = await database.queuedImageUploads
    .orderBy('queuedAt')
    .toArray();
  let uploaded = 0;
  for (const upload of queued) {
    const image = await database.media.get(upload.mediaId);
    if (image) {
      try {
        await remote.uploadImage(image.id, image.blob, image.mimeType);
        uploaded++;
      } catch (error) {
        logCardSync('uploading an image failed, will retry', {
          mediaId: upload.mediaId,
          error: String(error),
        });
        continue;
      }
    }
    await database.transaction('rw', database.queuedImageUploads, async () => {
      const current = await database.queuedImageUploads.get(upload.mediaId);
      if (current?.queuedAt === upload.queuedAt) {
        await database.queuedImageUploads.delete(upload.mediaId);
      }
    });
  }
  if (uploaded > 0) logCardSync('uploaded images', { count: uploaded });
  return uploaded;
}

/** Images cards use that this device doesn't have, for the cards due soonest
 *  first. Images the cloud recently didn't have are left out. */
export async function listImagesToDownload(
  database: BenkyouDB,
): Promise<{ mediaId: string; card: Card }[]> {
  const [cards, scheduling, localIds, missingIds, uploadIds] =
    await Promise.all([
      database.cards.toArray(),
      database.scheduling.toArray(),
      database.media.toCollection().primaryKeys(),
      database.missingImages
        .where('checkedAt')
        .above(
          Temporal.Now.instant().epochMilliseconds - MISSING_IMAGE_RECHECK_MS,
        )
        .primaryKeys(),
      database.queuedImageUploads.toCollection().primaryKeys(),
    ]);
  const skip = new Set([...localIds, ...missingIds, ...uploadIds]);
  const soonestDueByCard = new Map<string, number>();
  for (const row of scheduling) {
    const soonest = soonestDueByCard.get(row.cardId);
    if (soonest === undefined || row.due < soonest) {
      soonestDueByCard.set(row.cardId, row.due);
    }
  }
  const byDue = [...cards].sort(
    (a, b) =>
      (soonestDueByCard.get(a.id) ?? Infinity) -
      (soonestDueByCard.get(b.id) ?? Infinity),
  );

  const wanted = new Map<string, Card>();
  for (const card of byDue) {
    for (const mediaId of card.content.images) {
      if (!skip.has(mediaId) && !wanted.has(mediaId)) {
        wanted.set(mediaId, card);
      }
    }
  }
  return [...wanted].map(([mediaId, card]) => ({ mediaId, card }));
}

/** Downloads one image onto this device, or notes that the cloud doesn't
 *  have it. */
export async function downloadCardImage(
  database: BenkyouDB,
  remote: CardImageRemote,
  mediaId: string,
  isStopped: () => boolean = () => false,
): Promise<'downloaded' | 'missing' | 'failed'> {
  let image;
  try {
    image = await remote.downloadImage(mediaId);
  } catch (error) {
    logCardSync('downloading an image failed', {
      mediaId,
      error: String(error),
    });
    return 'failed';
  }
  if (isStopped()) return 'failed';
  const now = Temporal.Now.instant().epochMilliseconds;
  if (!image || image.blob.size === 0) {
    await database.missingImages.put({ mediaId, checkedAt: now });
    return 'missing';
  }
  await database.media.put({
    id: mediaId,
    blob: image.blob,
    mimeType: image.mimeType,
    updatedAt: now,
  });
  return 'downloaded';
}

export async function downloadMissingImages(
  database: BenkyouDB,
  remote: CardImageRemote,
  isStopped: () => boolean,
): Promise<number> {
  const wanted = await listImagesToDownload(database);
  let downloaded = 0;
  let next = 0;

  async function downloadNext(): Promise<void> {
    while (next < wanted.length && !isStopped()) {
      const { mediaId, card } = wanted[next++];
      const result = await downloadCardImage(
        database,
        remote,
        mediaId,
        isStopped,
      );
      if (result === 'downloaded') downloaded++;
      if (result === 'missing') {
        logCardSync('image missing from the cloud', {
          card: describeCardForLog(card),
          mediaId,
        });
      }
    }
  }

  await Promise.all(
    Array.from({ length: DOWNLOADS_AT_ONCE }, () => downloadNext()),
  );
  if (downloaded > 0) logCardSync('downloaded images', { count: downloaded });
  return downloaded;
}
