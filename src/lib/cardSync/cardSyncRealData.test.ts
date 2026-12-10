import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { BenkyouDB } from '../db/schema';
import type { CardsExport } from '../../services/exportCards';
import { createInMemoryCardSyncRemote } from '../../test/createInMemoryCardSyncRemote';
import { createInMemoryCardImageRemote } from '../../test/createInMemoryCardImageRemote';
import { createCardSync } from './createCardSync';
import {
  deleteCardForSync,
  saveCardsForSync,
  saveSchedulingRowsForSync,
} from './localWrites';
import { clearCardsOnDevice, queueDeviceCardsForCloud } from './moveToCardSync';

/** Points at a file from the app's Export cards button. Real cards stay out
 *  of the repo, so this only runs when a file is given. */
const exportPath = process.env.BENKYOU_CARDS_EXPORT;

const openDatabases: BenkyouDB[] = [];

afterEach(async () => {
  for (const database of openDatabases.splice(0)) {
    database.close();
    await database.delete();
  }
});

function createDevice(
  remote: ReturnType<typeof createInMemoryCardSyncRemote>,
  images = createInMemoryCardImageRemote(),
) {
  const database = new BenkyouDB(`real-${crypto.randomUUID()}`);
  openDatabases.push(database);
  const sync = createCardSync({
    database,
    remote,
    images,
    handlers: {
      chooseCardVersion: async () => 'local',
      confirmDeletions: async () => true,
    },
  });
  return { database, sync };
}

async function readSortedState(database: BenkyouDB) {
  const cards = await database.cards.orderBy('id').toArray();
  const scheduling = await database.scheduling.orderBy('id').toArray();
  return { cards, scheduling };
}

describe.skipIf(!exportPath)(
  'card sync with exported real cards',
  { timeout: 120_000 },
  () => {
    const cardsExport = exportPath
      ? (JSON.parse(readFileSync(exportPath, 'utf8')) as CardsExport)
      : { cards: [], scheduling: [], exportedAt: '' };

    async function setUpTwoDevices() {
      const remote = createInMemoryCardSyncRemote();
      const phone = createDevice(remote);
      const laptop = createDevice(remote);
      await saveCardsForSync(cardsExport.cards, phone.database);
      await saveSchedulingRowsForSync(cardsExport.scheduling, phone.database);
      await phone.sync.syncNow();
      await laptop.sync.syncNow();
      return { remote, phone, laptop };
    }

    describe('a new device', () => {
      it('ends up with exactly the same cards and schedules', async () => {
        const { phone, laptop } = await setUpTwoDevices();

        expect(await readSortedState(laptop.database)).toEqual(
          await readSortedState(phone.database),
        );
        expect(await laptop.database.cards.count()).toBe(
          cardsExport.cards.length,
        );
      });
    });

    describe('a sync with nothing new', () => {
      it('sends and changes nothing', async () => {
        const { remote, laptop } = await setUpTwoDevices();
        const cloudBefore = structuredClone(remote.documents);
        const before = await readSortedState(laptop.database);

        await laptop.sync.syncNow();

        expect(remote.documents).toEqual(cloudBefore);
        expect(await readSortedState(laptop.database)).toEqual(before);
      });
    });

    describe('a day of reviews, edits and deletes on both devices', () => {
      it('ends with both devices the same and only the deleted cards gone', async () => {
        const { phone, laptop } = await setUpTwoDevices();
        const rows = await laptop.database.scheduling.toArray();
        const reviewedAt = Temporal.Now.instant().epochMilliseconds;
        await saveSchedulingRowsForSync(
          rows.slice(0, 100).map((row) => ({
            ...row,
            fsrs: {
              ...row.fsrs,
              last_review: reviewedAt,
              reps: row.fsrs.reps + 1,
            },
            updatedAt: reviewedAt,
          })),
          laptop.database,
        );
        const cards = await phone.database.cards.orderBy('id').toArray();
        await saveCardsForSync(
          cards.slice(0, 5).map((card) => ({ ...card, updatedAt: reviewedAt })),
          phone.database,
        );
        const deletedIds = cards.slice(-3).map((card) => card.id);
        for (const id of deletedIds)
          await deleteCardForSync(id, phone.database);

        await phone.sync.syncNow();
        await laptop.sync.syncNow();
        await phone.sync.syncNow();

        expect(await readSortedState(laptop.database)).toEqual(
          await readSortedState(phone.database),
        );
        expect(await laptop.database.cards.count()).toBe(
          cardsExport.cards.length - deletedIds.length,
        );
      });
    });
    describe('card images', () => {
      async function setUpImageCloud() {
        const images = createInMemoryCardImageRemote();
        const imageIds = [
          ...new Set(cardsExport.cards.flatMap((card) => card.content.images)),
        ];
        const lostIds = imageIds.filter((_, index) => index % 50 === 0);
        for (const mediaId of imageIds) {
          if (lostIds.includes(mediaId)) continue;
          images.images.set(mediaId, {
            blob: new Blob([mediaId], { type: 'image/jpeg' }),
            mimeType: 'image/jpeg',
          });
        }
        const remote = createInMemoryCardSyncRemote();
        const phone = createDevice(remote, images);
        await saveCardsForSync(cardsExport.cards, phone.database);
        await saveSchedulingRowsForSync(cardsExport.scheduling, phone.database);
        await phone.sync.syncNow();
        const laptop = createDevice(remote, images);
        await laptop.sync.syncNow();
        await laptop.sync.downloadImagesNow();
        return { images, imageIds, lostIds, laptop };
      }

      describe('on a new device', () => {
        it('downloads every image the cloud has', async () => {
          const { imageIds, lostIds, laptop } = await setUpImageCloud();

          expect(await laptop.database.media.count()).toBe(
            imageIds.length - lostIds.length,
          );
        });
      });

      describe('on the next sync', () => {
        it('asks for no image again, found or missing', async () => {
          const { images, laptop } = await setUpImageCloud();
          images.downloadRequests.length = 0;

          await laptop.sync.syncNow();
          await laptop.sync.downloadImagesNow();

          expect(images.downloadRequests).toEqual([]);
        });
      });
    });
    describe('moving from the old sync', () => {
      it("gives the replaced device exactly the copied device's cards", async () => {
        const remote = createInMemoryCardSyncRemote();
        const phone = createDevice(remote);
        const laptop = createDevice(remote);
        for (const device of [phone, laptop]) {
          await device.database.cards.bulkPut(cardsExport.cards);
          await device.database.scheduling.bulkPut(cardsExport.scheduling);
        }

        await queueDeviceCardsForCloud(phone.database);
        await phone.sync.syncNow();
        await clearCardsOnDevice(laptop.database);
        await laptop.sync.syncNow();

        expect(await readSortedState(laptop.database)).toEqual(
          await readSortedState(phone.database),
        );
        expect(await laptop.database.cards.count()).toBe(
          cardsExport.cards.length,
        );
      });
    });
  },
);
