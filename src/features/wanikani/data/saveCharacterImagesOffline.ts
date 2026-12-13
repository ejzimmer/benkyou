import { CHARACTER_IMAGE_CACHE_NAME } from './characterImageCacheName';
import { db } from './db';
import { findCharacterImage } from './findCharacterImage';

/** Saves the pictures that stand in for radicals with no characters. */
export async function saveCharacterImagesOffline() {
  const subjects = await db.subjects.toArray();
  const imageUrls = subjects.flatMap(({ data }) => {
    if (data.characters !== null) return [];
    const image = findCharacterImage(data);
    return image ? [image.url] : [];
  });
  const cache = await caches.open(CHARACTER_IMAGE_CACHE_NAME);
  const savedUrls = new Set((await cache.keys()).map(({ url }) => url));

  await Promise.all(
    imageUrls
      .filter((url) => !savedUrls.has(url))
      .map(async (url) => {
        // Fetched the way an <image> loads it, without CORS, so it saves
        // whatever headers WaniKani's image host sends.
        const response = await fetch(url, { mode: 'no-cors' });
        await cache.put(url, response);
      }),
  );
}
