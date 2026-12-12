import {
  getBlob,
  ref,
  StorageError,
  StorageErrorCode,
  uploadBytes,
  type FirebaseStorage,
} from 'firebase/storage';
import { withStorageTimeout } from './storageTimeout';
import type { CardImageRemote } from './cardSyncTypes';

function buildMediaStoragePath(uid: string, mediaId: string): string {
  return `users/${uid}/media/${mediaId}`;
}

function isStorageObjectNotFound(error: unknown): boolean {
  return (
    error instanceof StorageError &&
    error.code === `storage/${StorageErrorCode.OBJECT_NOT_FOUND}`
  );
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
