import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card } from '../../domain/types';
import { BenkyouDB, type SchedulingRow } from '../db/schema';
import { createEmptyFsrsCard, serializeFsrs } from '../srs/schedule';
import {
  createInMemoryCardSyncRemote,
  type InMemoryCardSyncRemote,
} from '../../test/createInMemoryCardSyncRemote';
import { createInMemoryCardImageRemote } from '../../test/createInMemoryCardImageRemote';
import { createCardSync, type CardSync } from './createCardSync';
import { saveCardsForSync } from './localWrites';
import {
  clearCardsOnDevice,
  countCardsOnDevice,
  hasMovedToCardSync,
  markMovedToCardSync,
  queueDeviceCardsForCloud,
} from './moveToCardSync';

type Device = { database: BenkyouDB; sync: CardSync };

let remote: InMemoryCardSyncRemote;
let devices: Device[] = [];

function createDevice(): Device {
  const database = new BenkyouDB(`device-${crypto.randomUUID()}`);
  const device = {
    database,
    sync: createCardSync({
      database,
      remote,
      images: createInMemoryCardImageRemote(),
      handlers: {
        chooseCardVersion: vi.fn(async () => 'local' as const),
        confirmDeletions: vi.fn(async () => true),
      },
    }),
  };
  devices.push(device);
  return device;
}

function createVocabularyCard(wordJa: string): Card {
  return {
    id: `card-${wordJa}`,
    deckId: 'deck',
    kind: 'vocabulary',
    content: {
      wordJa,
      definitionsEn: ['meaning'],
      images: [],
      exampleSentences: [],
    },
    updatedAt: 1,
  };
}

function createSchedulingRow(cardId: string, lastReviewMs = 5): SchedulingRow {
  return {
    id: `${cardId}:vocab_type_reading`,
    cardId,
    modeId: 'vocab_type_reading',
    fsrs: {
      ...serializeFsrs(createEmptyFsrsCard()),
      due: 0,
      last_review: lastReviewMs,
      reps: 1,
    },
    due: 0,
    updatedAt: lastReviewMs,
  };
}

/** Saves cards the way the old sync left them: on the device, not queued. */
async function saveOldSyncData(
  device: Device,
  words: string[],
  orphanCardIds: string[] = [],
) {
  const cards = words.map(createVocabularyCard);
  await device.database.cards.bulkPut(cards);
  await device.database.scheduling.bulkPut([
    ...cards.map((card) => createSchedulingRow(card.id)),
    ...orphanCardIds.map((cardId) => createSchedulingRow(cardId)),
  ]);
}

async function listWords(device: Device): Promise<string[]> {
  const cards = await device.database.cards.toArray();
  return cards
    .map((card) => (card.kind === 'vocabulary' ? card.content.wordJa : ''))
    .sort();
}

beforeEach(() => {
  remote = createInMemoryCardSyncRemote();
  localStorage.clear();
});

afterEach(async () => {
  for (const device of devices) {
    device.sync.stop();
    await device.database.delete();
  }
  devices = [];
});

describe('moving to the new card sync', () => {
  describe('counting the cards on a device', () => {
    it('leaves out schedules whose card is gone', async () => {
      const device = createDevice();
      await saveOldSyncData(device, ['猫', '犬'], ['card-gone']);

      expect(await countCardsOnDevice(device.database)).toEqual({
        cards: 2,
        schedules: 2,
        orphanSchedules: 1,
      });
    });
  });

  describe('copying a device to the cloud', () => {
    it('sends every card and schedule', async () => {
      const device = createDevice();
      await saveOldSyncData(device, ['猫', '犬']);

      await queueDeviceCardsForCloud(device.database);
      await device.sync.syncNow();

      expect([...remote.documents.cards.keys()].sort()).toEqual([
        'card-犬',
        'card-猫',
      ]);
      expect(await remote.countDocuments('scheduling')).toBe(2);
    });

    it('deletes schedules whose card is gone instead of sending them', async () => {
      const device = createDevice();
      await saveOldSyncData(device, ['猫'], ['card-gone']);

      await queueDeviceCardsForCloud(device.database);
      await device.sync.syncNow();

      expect([...remote.documents.scheduling.keys()]).toEqual([
        'card-猫:vocab_type_reading',
      ]);
      expect(await device.database.scheduling.count()).toBe(1);
    });

    it('also sends cards added after the copy was queued', async () => {
      const device = createDevice();
      await saveOldSyncData(device, ['猫']);
      await queueDeviceCardsForCloud(device.database);
      await saveCardsForSync([createVocabularyCard('犬')], device.database);

      await device.sync.syncNow();

      expect(await remote.countDocuments('cards')).toBe(2);
    });
  });

  describe('replacing a device with the cloud copy', () => {
    it('ends up with the cloud cards, and cards only it had are gone', async () => {
      const copied = createDevice();
      await saveOldSyncData(copied, ['猫', '犬']);
      await queueDeviceCardsForCloud(copied.database);
      await copied.sync.syncNow();
      const replaced = createDevice();
      await saveOldSyncData(replaced, ['猫', '鳥']);

      await clearCardsOnDevice(replaced.database);
      await replaced.sync.syncNow();

      expect(await listWords(replaced)).toEqual(['犬', '猫']);
      expect(await replaced.database.scheduling.count()).toBe(2);
    });

    it('keeps the images already on the device', async () => {
      const device = createDevice();
      await device.database.media.put({
        id: 'image-1',
        blob: new Blob(['image']),
        mimeType: 'image/png',
        updatedAt: 1,
      });

      await clearCardsOnDevice(device.database);

      expect(await device.database.media.get('image-1')).toMatchObject({
        id: 'image-1',
      });
    });

    it('sends nothing back to the cloud', async () => {
      const copied = createDevice();
      await saveOldSyncData(copied, ['猫']);
      await queueDeviceCardsForCloud(copied.database);
      await copied.sync.syncNow();
      const replaced = createDevice();
      await saveCardsForSync([createVocabularyCard('鳥')], replaced.database);
      const sendChanges = vi.spyOn(remote, 'sendChanges');

      await clearCardsOnDevice(replaced.database);
      await replaced.sync.syncNow();

      expect(await listWords(replaced)).toEqual(['猫']);
      expect(sendChanges).not.toHaveBeenCalled();
    });
  });

  describe('remembering the move', () => {
    it('remembers it for the signed-in user only', () => {
      markMovedToCardSync('erin');

      expect(hasMovedToCardSync('erin')).toBe(true);
      expect(hasMovedToCardSync('someone-else')).toBe(false);
    });
  });
});
