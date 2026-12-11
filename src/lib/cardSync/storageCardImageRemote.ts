import {
  getBlob,
  ref,
  uploadBytes,
  type FirebaseStorage,
} from 'firebase/storage';
import { withStorageTimeout } from './storageTimeout';
import type { CardImageRemote } from './cardSyncTypes';

function buildMediaStoragePath(uid: string, mediaId: string): string {
  return `users/${uid}/media/${mediaId}`;
}

function isStorageObjectNotFound(error: unknown): boolean {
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

export function createStorageCardImageRemote(
  storage: FirebaseStorage,
  uid: string,
): CardImageRemote {
  const getImageRef = (mediaId: string) =>
    ref(storage, buildMediaStoragePath(uid, mediaId));

  return {
    async uploadImage(mediaId, blob, mimeType) {
      await withStorageTimeout(`upload ${mediaId}`, () =>
        uploadBytes(getImageRef(mediaId), blob, { contentType: mimeType }),
      );
    },

    async downloadImage(mediaId) {
      try {
        const blob = await withStorageTimeout(`download ${mediaId}`, () =>
          getBlob(getImageRef(mediaId)),
        );
        return { blob, mimeType: blob.type || 'image/jpeg' };
      } catch (error) {
        if (isStorageObjectNotFound(error)) return null;
        throw error;
      }
    },
  };
}
