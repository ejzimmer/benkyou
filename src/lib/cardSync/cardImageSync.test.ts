import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Card } from '../../domain/types';
import { BenkyouDB, type MediaRow } from '../db/schema';
import { createInMemoryCardSyncRemote } from '../../test/createInMemoryCardSyncRemote';
import {
  createInMemoryCardImageRemote,
  type InMemoryCardImageRemote,
} from '../../test/createInMemoryCardImageRemote';
import { createCardSync, type CardSync } from './createCardSync';
import { deleteImageOnDevice, saveImageForSync } from './localImages';
import { saveCardsForSync, saveSchedulingRowsForSync } from './localWrites';
import {
  listImagesToDownload,
  MISSING_IMAGE_RECHECK_MS,
} from './transferCardImages';
import { createEmptyFsrsCard, serializeFsrs } from '../srs/schedule';

type Device = { database: BenkyouDB; sync: CardSync };

let cloud: ReturnType<typeof createInMemoryCardSyncRemote>;
let imageCloud: InMemoryCardImageRemote;
const openDatabases: BenkyouDB[] = [];

beforeEach(() => {
  cloud = createInMemoryCardSyncRemote();
  imageCloud = createInMemoryCardImageRemote();
});

afterEach(async () => {
  for (const database of openDatabases.splice(0)) {
    database.close();
    await database.delete();
  }
});

function createDevice(): Device {
  const database = new BenkyouDB(`images-${crypto.randomUUID()}`);
  openDatabases.push(database);
  return {
    database,
    sync: createCardSync({
      database,
      remote: cloud,
      images: imageCloud,
      handlers: {
        chooseCardVersion: async () => 'local',
        chooseWritingVersion: async () => 'local',
        confirmDeletions: async () => true,
      },
    }),
  };
}

function createImage(mediaId: string): MediaRow {
  return {
    id: mediaId,
    blob: new Blob([mediaId], { type: 'image/png' }),
    mimeType: 'image/png',
    updatedAt: 1,
  };
}

function createCardWithImages(word: string, images: string[]): Card {
  return {
    id: `card-${word}`,
    kind: 'vocabulary',
    content: {
      wordJa: word,
      definitionsEn: ['x'],
      images,
      exampleSentences: [],
    },
    updatedAt: 1,
  };
}

async function syncAndDownload(device: Device) {
  await device.sync.syncNow();
  await device.sync.downloadImagesNow();
}

describe('card image sync', () => {
  describe('an image added to a card on one device', () => {
    it('reaches the other device', async () => {
      const phone = createDevice();
      const laptop = createDevice();
      await saveImageForSync(createImage('neko.png'), phone.database);
      await saveCardsForSync(
        [createCardWithImages('猫', ['neko.png'])],
        phone.database,
      );

      await syncAndDownload(phone);
      await syncAndDownload(laptop);

      expect((await laptop.database.media.get('neko.png'))?.mimeType).toBe(
        'image/png',
      );
    });

    it('is in the cloud before the card that uses it', async () => {
      const phone = createDevice();
      await saveImageForSync(createImage('neko.png'), phone.database);
      await saveCardsForSync(
        [createCardWithImages('猫', ['neko.png'])],
        phone.database,
      );
      let imageInCloudWhenCardSent: boolean | undefined;
      const sendChanges = cloud.sendChanges;
      cloud.sendChanges = async (changes) => {
        imageInCloudWhenCardSent ??= imageCloud.images.has('neko.png');
        await sendChanges(changes);
      };

      await phone.sync.syncNow();

      expect(imageInCloudWhenCardSent).toBe(true);
    });
  });

  describe('an image that fails to upload', () => {
    async function saveCardWhileUploadsFail() {
      const phone = createDevice();
      imageCloud.uploadImage = async () => {
        throw new Error('storage unavailable');
      };
      await saveImageForSync(createImage('neko.png'), phone.database);
      await saveCardsForSync(
        [
          createCardWithImages('猫', ['neko.png']),
          createCardWithImages('犬', []),
        ],
        phone.database,
      );
      await phone.sync.syncNow();
      return phone;
    }

    it('holds back the card that uses it', async () => {
      await saveCardWhileUploadsFail();

      expect(cloud.documents.cards.has('card-猫')).toBe(false);
    });

    it('still sends other changes', async () => {
      await saveCardWhileUploadsFail();

      expect(cloud.documents.cards.has('card-犬')).toBe(true);
    });

    it('sends the card once the image uploads', async () => {
      const phone = await saveCardWhileUploadsFail();
      const working = createInMemoryCardImageRemote();
      imageCloud.uploadImage = working.uploadImage;

      await phone.sync.syncNow();

      expect(working.images.has('neko.png')).toBe(true);
      expect(cloud.documents.cards.has('card-猫')).toBe(true);
    });
  });

  describe('a sync when every image is already on the device', () => {
    it('downloads nothing', async () => {
      const phone = createDevice();
      const laptop = createDevice();
      await saveImageForSync(createImage('neko.png'), phone.database);
      await saveCardsForSync(
        [createCardWithImages('猫', ['neko.png'])],
        phone.database,
      );
      await syncAndDownload(phone);
      await syncAndDownload(laptop);
      imageCloud.downloadRequests.length = 0;

      await syncAndDownload(laptop);

      expect(imageCloud.downloadRequests).toEqual([]);
    });
  });

  describe('an image missing from the cloud', () => {
    async function syncCardWithLostImage() {
      const phone = createDevice();
      const laptop = createDevice();
      await saveCardsForSync(
        [createCardWithImages('猫', ['lost.png'])],
        phone.database,
      );
      await syncAndDownload(phone);
      await syncAndDownload(laptop);
      return laptop;
    }

    it('is asked for once and then left alone', async () => {
      const laptop = await syncCardWithLostImage();

      await syncAndDownload(laptop);

      expect(imageCloud.downloadRequests).toEqual(['lost.png', 'lost.png']);
    });

    it('is asked for again when its card changes', async () => {
      const laptop = await syncCardWithLostImage();
      const phone = createDevice();
      await saveCardsForSync(
        [{ ...createCardWithImages('猫', ['lost.png']), updatedAt: 2 }],
        phone.database,
      );
      await phone.sync.syncNow();

      await laptop.sync.syncNow();

      expect(await listImagesToDownload(laptop.database)).toEqual([
        expect.objectContaining({ mediaId: 'lost.png' }),
      ]);
    });

    it('is asked for again once a week has passed', async () => {
      const laptop = await syncCardWithLostImage();
      await laptop.database.missingImages.put({
        mediaId: 'lost.png',
        checkedAt:
          Temporal.Now.instant().epochMilliseconds -
          MISSING_IMAGE_RECHECK_MS -
          1,
      });

      expect(await listImagesToDownload(laptop.database)).toEqual([
        expect.objectContaining({ mediaId: 'lost.png' }),
      ]);
    });
  });

  describe('an image removed on one device', () => {
    it('stays in the cloud', async () => {
      const phone = createDevice();
      await saveImageForSync(createImage('neko.png'), phone.database);
      await syncAndDownload(phone);

      await deleteImageOnDevice('neko.png', phone.database);
      await syncAndDownload(phone);

      expect(imageCloud.images.has('neko.png')).toBe(true);
    });
  });

  describe('listing images to download', () => {
    it('puts images for cards due sooner first', async () => {
      const laptop = createDevice();
      const later = createCardWithImages('後', ['later.png']);
      const sooner = createCardWithImages('先', ['sooner.png']);
      await saveCardsForSync([later, sooner], laptop.database);
      const fsrs = serializeFsrs(createEmptyFsrsCard());
      await saveSchedulingRowsForSync(
        [
          {
            id: 'l',
            cardId: later.id,
            modeId: 'vocab_type_reading',
            fsrs,
            due: 2000,
            updatedAt: 1,
          },
          {
            id: 's',
            cardId: sooner.id,
            modeId: 'vocab_type_reading',
            fsrs,
            due: 1000,
            updatedAt: 1,
          },
        ],
        laptop.database,
      );

      const wanted = await listImagesToDownload(laptop.database);

      expect(wanted.map(({ mediaId }) => mediaId)).toEqual([
        'sooner.png',
        'later.png',
      ]);
    });
  });
});
