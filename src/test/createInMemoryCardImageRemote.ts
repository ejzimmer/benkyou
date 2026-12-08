import type {
  CardImageRemote,
  DownloadedImage,
} from '../lib/cardSync/cardSyncTypes';

export type InMemoryCardImageRemote = CardImageRemote & {
  images: Map<string, DownloadedImage>;
  downloadRequests: string[];
};

export function createInMemoryCardImageRemote(): InMemoryCardImageRemote {
  const images = new Map<string, DownloadedImage>();
  const downloadRequests: string[] = [];
  return {
    images,
    downloadRequests,
    async uploadImage(mediaId, blob, mimeType) {
      images.set(mediaId, { blob, mimeType });
    },
    async downloadImage(mediaId) {
      downloadRequests.push(mediaId);
      return images.get(mediaId) ?? null;
    },
  };
}
