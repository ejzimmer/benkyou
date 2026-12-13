import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Resource, Subject } from '../api/types';
import { clearDatabase, db } from './db';
import { saveCharacterImagesOffline } from './saveCharacterImagesOffline';

const IMAGE_URL = 'https://files.wanikani.com/radical.svg';

function createSubject(id: number, data: Partial<Subject>) {
  return { id, object: 'radical', data } as unknown as Resource<Subject>;
}

function createFakeCaches() {
  const saved = new Map<string, Response>();
  const cache = {
    keys: async () => [...saved.keys()].map((url) => new Request(url)),
    put: async (url: string, response: Response) => {
      saved.set(url, response);
    },
  };
  return { saved, caches: { open: async () => cache } };
}

describe('saveCharacterImagesOffline', () => {
  let saved: Map<string, Response>;
  const fetchImage = vi.fn(async () => new Response('<svg/>'));

  beforeEach(async () => {
    await clearDatabase();
    const fake = createFakeCaches();
    saved = fake.saved;
    vi.stubGlobal('caches', fake.caches);
    vi.stubGlobal('fetch', fetchImage);
    fetchImage.mockClear();
    await db.subjects.bulkPut([
      createSubject(1, {
        characters: null,
        character_images: [
          {
            url: IMAGE_URL,
            content_type: 'image/svg+xml',
            metadata: { inline_styles: true },
          },
        ],
      }),
      createSubject(2, { characters: '一', character_images: [] }),
    ]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('for a radical drawn with a picture', () => {
    it('saves the picture', async () => {
      await saveCharacterImagesOffline();

      expect([...saved.keys()]).toEqual([IMAGE_URL]);
    });

    describe('when the picture was saved before', () => {
      it('leaves it as it is', async () => {
        await saveCharacterImagesOffline();
        fetchImage.mockClear();

        await saveCharacterImagesOffline();

        expect(fetchImage).not.toHaveBeenCalled();
        expect([...saved.keys()]).toEqual([IMAGE_URL]);
      });
    });
  });

  describe('when the picture cannot be fetched', () => {
    it('fails', async () => {
      fetchImage.mockRejectedValueOnce(new TypeError('Failed to fetch'));

      await expect(saveCharacterImagesOffline()).rejects.toThrow(
        'Failed to fetch',
      );
    });
  });
});
