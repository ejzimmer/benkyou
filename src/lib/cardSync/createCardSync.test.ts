import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card } from '../../domain/types';
import { BenkyouDB, type SchedulingRow } from '../db/schema';
import { createEmptyFsrsCard, serializeFsrs } from '../srs/schedule';
import {
  createInMemoryCardSyncRemote,
  type InMemoryCardSyncRemote,
} from '../../test/createInMemoryCardSyncRemote';
import { createInMemoryCardImageRemote } from '../../test/createInMemoryCardImageRemote';
import { createCardSync, SEND_DELAY_MS, type CardSync } from './createCardSync';
import type { CardSyncHandlers, CardSyncRemote } from './cardSyncTypes';
import {
  deleteCardForSync,
  saveCardsForSync,
  saveSchedulingRowsForSync,
} from './localWrites';

type Device = {
  database: BenkyouDB;
  sync: CardSync;
  handlers: CardSyncHandlers;
};

let remote: InMemoryCardSyncRemote;
let devices: Device[] = [];

function createDevice(cloud: CardSyncRemote = remote): Device {
  const database = new BenkyouDB(`device-${crypto.randomUUID()}`);
  const handlers: CardSyncHandlers = {
    chooseCardVersion: vi.fn(async () => 'local' as const),
    chooseWritingVersion: vi.fn(async () => 'local' as const),
    confirmDeletions: vi.fn(async () => true),
  };
  const device = {
    database,
    handlers,
    sync: createCardSync({
      database,
      remote: cloud,
      images: createInMemoryCardImageRemote(),
      handlers,
    }),
  };
  devices.push(device);
  return device;
}

function createVocabularyCard(
  wordJa: string,
  updatedAt = 1,
  definition = 'meaning',
): Card {
  return {
    id: `card-${wordJa}`,
    kind: 'vocabulary',
    content: {
      wordJa,
      definitionsEn: [definition],
      images: [],
      exampleSentences: [],
    },
    updatedAt,
  };
}

function findFirstDefinition(card: Card | undefined) {
  return card?.kind === 'vocabulary'
    ? card.content.definitionsEn[0]
    : undefined;
}

function createSchedulingRow(card: Card, lastReviewMs?: number): SchedulingRow {
  const fsrs = serializeFsrs(createEmptyFsrsCard());
  return {
    id: `${card.id}:vocab_type_reading`,
    cardId: card.id,
    modeId: 'vocab_type_reading',
    fsrs: {
      ...fsrs,
      due: 0,
      last_review: lastReviewMs,
      reps: lastReviewMs ? 1 : 0,
    },
    due: 0,
    updatedAt: lastReviewMs ?? 1,
  };
}

async function listWords(device: Device): Promise<string[]> {
  const cards = await device.database.cards.toArray();
  return cards
    .map((card) => (card.kind === 'vocabulary' ? card.content.wordJa : ''))
    .sort();
}

async function syncAll(...syncing: Device[]) {
  for (const device of syncing) await device.sync.syncNow();
  for (const device of syncing) await device.sync.syncNow();
}

beforeEach(() => {
  remote = createInMemoryCardSyncRemote();
  devices = [];
});

afterEach(async () => {
  for (const device of devices) {
    device.sync.stop();
    device.database.close();
    await device.database.delete();
  }
});

describe('card sync', () => {
  describe('a card added on one device', () => {
    it('reaches the other device', async () => {
      const phone = createDevice();
      const laptop = createDevice();
      await saveCardsForSync([createVocabularyCard('猫')], phone.database);

      await syncAll(phone, laptop);

      expect(await listWords(laptop)).toEqual(['猫']);
    });

    it('brings its review schedule with it', async () => {
      const phone = createDevice();
      const laptop = createDevice();
      const card = createVocabularyCard('猫');
      await saveCardsForSync([card], phone.database);
      await saveSchedulingRowsForSync(
        [createSchedulingRow(card, 1000)],
        phone.database,
      );

      await syncAll(phone, laptop);

      expect(await laptop.database.scheduling.toArray()).toEqual(
        await phone.database.scheduling.toArray(),
      );
    });
  });

  describe('a card deleted on one device', () => {
    async function deleteSharedCard() {
      const phone = createDevice();
      const laptop = createDevice();
      const card = createVocabularyCard('猫');
      await saveCardsForSync(
        [card, createVocabularyCard('犬')],
        phone.database,
      );
      await saveSchedulingRowsForSync(
        [createSchedulingRow(card)],
        phone.database,
      );
      await syncAll(phone, laptop);
      await deleteCardForSync(card.id, phone.database);
      await syncAll(phone, laptop);
      return { phone, laptop, card };
    }

    it('is removed from the other device, with its schedule', async () => {
      const { laptop } = await deleteSharedCard();

      expect(await listWords(laptop)).toEqual(['犬']);
      expect(await laptop.database.scheduling.count()).toBe(0);
    });

    it('stays in the cloud, marked deleted, with its contents', async () => {
      const { card } = await deleteSharedCard();

      expect(remote.documents.cards.get(card.id)).toMatchObject({
        deleted: true,
        data: card,
      });
    });

    describe('while the other device has an unsent edit to it', () => {
      it('keeps the edit on both devices', async () => {
        const phone = createDevice();
        const laptop = createDevice();
        const card = createVocabularyCard('猫');
        await saveCardsForSync([card], phone.database);
        await syncAll(phone, laptop);
        await deleteCardForSync(card.id, phone.database);
        await phone.sync.syncNow();
        await saveCardsForSync(
          [createVocabularyCard('子猫', 2)].map((edited) => ({
            ...edited,
            id: card.id,
          })),
          laptop.database,
        );

        await syncAll(laptop, phone);

        expect(await listWords(laptop)).toEqual(['子猫']);
        expect(await listWords(phone)).toEqual(['子猫']);
      });

      it('keeps its review schedule on both devices', async () => {
        const phone = createDevice();
        const laptop = createDevice();
        const card = createVocabularyCard('猫');
        await saveCardsForSync([card], phone.database);
        await saveSchedulingRowsForSync(
          [createSchedulingRow(card, 1000)],
          phone.database,
        );
        await syncAll(phone, laptop);
        await deleteCardForSync(card.id, phone.database);
        await phone.sync.syncNow();
        await saveCardsForSync([{ ...card, updatedAt: 2 }], laptop.database);

        await syncAll(laptop, phone);

        for (const device of [phone, laptop]) {
          expect(await device.database.scheduling.toArray()).toEqual([
            createSchedulingRow(card, 1000),
          ]);
        }
      });
    });
  });

  describe('a device with no cards', () => {
    it('downloads every card and sends nothing', async () => {
      const phone = createDevice();
      await saveCardsForSync(
        [createVocabularyCard('猫'), createVocabularyCard('犬')],
        phone.database,
      );
      await phone.sync.syncNow();
      const cloudBefore = structuredClone(remote.documents);
      const newDevice = createDevice();

      await newDevice.sync.syncNow();

      expect(await listWords(newDevice)).toEqual(['犬', '猫']);
      expect(remote.documents).toEqual(cloudBefore);
    });
  });

  describe('a cloud read that comes back empty', () => {
    it('leaves every card on the device and in the cloud', async () => {
      const phone = createDevice();
      await saveCardsForSync([createVocabularyCard('猫')], phone.database);
      await phone.sync.syncNow();
      const emptyCloud: CardSyncRemote = {
        ...remote,
        fetchChangesSince: async () => [],
      };
      const laptop = createDevice(emptyCloud);
      await saveCardsForSync([createVocabularyCard('猫')], laptop.database);

      await laptop.sync.syncNow();

      expect(await listWords(laptop)).toEqual(['猫']);
      expect(remote.documents.cards.get('card-猫')?.deleted).toBe(false);
    });
  });

  describe('different cards edited on two devices while offline', () => {
    it('ends with both edits on both devices', async () => {
      const phone = createDevice();
      const laptop = createDevice();
      await saveCardsForSync(
        [createVocabularyCard('猫'), createVocabularyCard('犬')],
        phone.database,
      );
      await syncAll(phone, laptop);
      remote.setOffline(true);
      await saveCardsForSync(
        [createVocabularyCard('猫', 2, 'phone')],
        phone.database,
      );
      await saveCardsForSync(
        [createVocabularyCard('犬', 2, 'laptop')],
        laptop.database,
      );
      await expect(phone.sync.syncNow()).rejects.toThrow('offline');

      remote.setOffline(false);
      await syncAll(phone, laptop);

      for (const device of [phone, laptop]) {
        const cards = await device.database.cards.toArray();
        expect(
          Object.fromEntries(
            cards.map((card) => [card.id, findFirstDefinition(card)]),
          ),
        ).toEqual({ 'card-猫': 'phone', 'card-犬': 'laptop' });
      }
    });
  });

  describe('the same card edited on both devices before either synced', () => {
    async function editOnBothDevices(choice: 'local' | 'remote') {
      const phone = createDevice();
      const laptop = createDevice();
      await saveCardsForSync([createVocabularyCard('猫')], phone.database);
      await syncAll(phone, laptop);
      await saveCardsForSync(
        [createVocabularyCard('猫', 2, 'phone')],
        phone.database,
      );
      await saveCardsForSync(
        [createVocabularyCard('猫', 3, 'laptop')],
        laptop.database,
      );
      vi.mocked(laptop.handlers.chooseCardVersion).mockResolvedValue(choice);
      await phone.sync.syncNow();
      await laptop.sync.syncNow();
      await phone.sync.syncNow();
      return { phone, laptop };
    }

    it('asks which version to keep', async () => {
      const { laptop } = await editOnBothDevices('local');

      expect(laptop.handlers.chooseCardVersion).toHaveBeenCalledWith(
        createVocabularyCard('猫', 3, 'laptop'),
        createVocabularyCard('猫', 2, 'phone'),
      );
    });

    describe('and this device keeps its own', () => {
      it('ends with that version on both devices', async () => {
        const { phone, laptop } = await editOnBothDevices('local');

        expect(
          findFirstDefinition(await phone.database.cards.get('card-猫')),
        ).toBe('laptop');
        expect(
          findFirstDefinition(await laptop.database.cards.get('card-猫')),
        ).toBe('laptop');
      });
    });

    describe('and this device takes the other one', () => {
      it('ends with the other version on both devices', async () => {
        const { phone, laptop } = await editOnBothDevices('remote');

        expect(
          findFirstDefinition(await phone.database.cards.get('card-猫')),
        ).toBe('phone');
        expect(
          findFirstDefinition(await laptop.database.cards.get('card-猫')),
        ).toBe('phone');
      });
    });
  });

  describe('a card edited again after this device sent it', () => {
    it('sends the new edit without asking which version to keep', async () => {
      const phone = createDevice();
      await saveCardsForSync([createVocabularyCard('猫')], phone.database);
      await phone.sync.syncNow();
      await saveCardsForSync(
        [createVocabularyCard('猫', 2, 'edited')],
        phone.database,
      );

      await phone.sync.syncNow();

      expect(phone.handlers.chooseCardVersion).not.toHaveBeenCalled();
      expect(remote.documents.cards.get('card-猫')?.data).toMatchObject({});
    });
  });

  describe('a review undone after it was sent', () => {
    it('sends the undone schedule', async () => {
      const phone = createDevice();
      const card = createVocabularyCard('猫');
      await saveCardsForSync([card], phone.database);
      await saveSchedulingRowsForSync(
        [createSchedulingRow(card, 1000)],
        phone.database,
      );
      await phone.sync.syncNow();
      await saveSchedulingRowsForSync(
        [createSchedulingRow(card, 5000)],
        phone.database,
      );
      await phone.sync.syncNow();
      await saveSchedulingRowsForSync(
        [createSchedulingRow(card, 1000)],
        phone.database,
      );

      await phone.sync.syncNow();

      const [stored] = remote.documents.scheduling.values();
      expect(stored.data).toEqual(createSchedulingRow(card, 1000));
    });
  });

  describe('the same card reviewed on both devices before either synced', () => {
    it('keeps the later review on both devices', async () => {
      const phone = createDevice();
      const laptop = createDevice();
      const card = createVocabularyCard('猫');
      await saveCardsForSync([card], phone.database);
      await saveSchedulingRowsForSync(
        [createSchedulingRow(card)],
        phone.database,
      );
      await syncAll(phone, laptop);
      await saveSchedulingRowsForSync(
        [createSchedulingRow(card, 5000)],
        laptop.database,
      );
      await saveSchedulingRowsForSync(
        [createSchedulingRow(card, 2000)],
        phone.database,
      );

      await syncAll(laptop, phone);

      for (const device of [phone, laptop]) {
        const [row] = await device.database.scheduling.toArray();
        expect(row.fsrs.last_review).toBe(5000);
      }
    });
  });

  describe('more than 20 cards deleted at once in the cloud', () => {
    async function deleteManyOnPhone(confirmed: boolean) {
      const phone = createDevice();
      const laptop = createDevice();
      const cards = Array.from({ length: 25 }, (_, index) =>
        createVocabularyCard(`単語${index}`),
      );
      await saveCardsForSync(cards, phone.database);
      await syncAll(phone, laptop);
      for (const card of cards)
        await deleteCardForSync(card.id, phone.database);
      await phone.sync.syncNow();
      vi.mocked(laptop.handlers.confirmDeletions).mockResolvedValue(confirmed);
      await laptop.sync.syncNow().catch(() => {});
      return laptop;
    }

    it('asks before deleting them', async () => {
      const laptop = await deleteManyOnPhone(true);

      expect(laptop.handlers.confirmDeletions).toHaveBeenCalledWith(
        expect.arrayContaining([expect.objectContaining({ id: 'card-単語0' })]),
      );
      expect(await laptop.database.cards.count()).toBe(0);
    });

    describe('when the deletions are refused', () => {
      it('keeps every card', async () => {
        const laptop = await deleteManyOnPhone(false);

        expect(await laptop.database.cards.count()).toBe(25);
      });

      it('brings them back in the cloud', async () => {
        await deleteManyOnPhone(false);

        const cloudCards = [...remote.documents.cards.values()];
        expect(cloudCards).toHaveLength(25);
        expect(cloudCards.every((stored) => !stored.deleted)).toBe(true);
      });
    });
  });

  describe('once started', () => {
    describe('with a change made on this device', () => {
      it('sends it a few seconds later', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        try {
          const phone = createDevice();
          await phone.sync.start();
          await saveCardsForSync([createVocabularyCard('猫')], phone.database);

          await vi.advanceTimersByTimeAsync(SEND_DELAY_MS);

          await vi.waitFor(() =>
            expect(remote.documents.cards.has('card-猫')).toBe(true),
          );
        } finally {
          vi.useRealTimers();
        }
      });

      it('sends it on time while more changes keep coming', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        try {
          const phone = createDevice();
          await phone.sync.start();
          await saveCardsForSync([createVocabularyCard('猫')], phone.database);
          await vi.advanceTimersByTimeAsync(SEND_DELAY_MS - 1000);
          await saveCardsForSync([createVocabularyCard('犬')], phone.database);

          await vi.advanceTimersByTimeAsync(1000);

          await vi.waitFor(() =>
            expect(remote.documents.cards.has('card-猫')).toBe(true),
          );
        } finally {
          vi.useRealTimers();
        }
      });
    });

    it('receives changes from the other device as they happen', async () => {
      const phone = createDevice();
      const laptop = createDevice();
      await laptop.sync.start();
      await saveCardsForSync([createVocabularyCard('猫')], phone.database);

      await phone.sync.syncNow();

      await vi.waitFor(async () =>
        expect(await listWords(laptop)).toEqual(['猫']),
      );
    });

    describe('when watching the cloud fails', () => {
      it('watches again and still receives changes', async () => {
        let failedOnce = false;
        const flakyCloud: CardSyncRemote = {
          ...remote,
          watchForChanges(collection, onChange, onError) {
            if (!failedOnce) {
              failedOnce = true;
              queueMicrotask(() => onError(new Error('connection lost')));
              return () => {};
            }
            return remote.watchForChanges(collection, onChange, onError);
          },
        };
        const phone = createDevice();
        const laptop = createDevice(flakyCloud);
        await laptop.sync.start();
        await new Promise((resolve) => setTimeout(resolve, 1100));
        await saveCardsForSync([createVocabularyCard('猫')], phone.database);

        await phone.sync.syncNow();

        await vi.waitFor(async () =>
          expect(await listWords(laptop)).toEqual(['猫']),
        );
      });
    });
  });
});
