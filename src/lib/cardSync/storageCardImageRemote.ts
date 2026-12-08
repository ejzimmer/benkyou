import {
  getBlob,
  ref,
  uploadBytes,
  type FirebaseStorage,
} from 'firebase/storage';
import {
  buildMediaStoragePath,
  isStorageObjectNotFound,
} from '../sync/mediaSync';
import { withStorageTimeout } from '../sync/storageTimeout';
import type { CardImageRemote } from './cardSyncTypes';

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
