import { afterEach, describe, expect, it } from 'vitest';
import type { Card } from '../../domain/types';
import { BenkyouDB, type SchedulingRow } from '../db/schema';
import { createEmptyFsrsCard, serializeFsrs } from '../srs/schedule';
import {
  createInMemoryCardSyncRemote,
  type InMemoryCardSyncRemote,
} from '../../test/createInMemoryCardSyncRemote';
import { createInMemoryCardImageRemote } from '../../test/createInMemoryCardImageRemote';
import { createCardSync, type CardSync } from './createCardSync';
import {
  deleteCardForSync,
  saveCardsForSync,
  saveSchedulingRowsForSync,
} from './localWrites';

type Device = { database: BenkyouDB; sync: CardSync };

const openDatabases: BenkyouDB[] = [];

afterEach(async () => {
  for (const database of openDatabases.splice(0)) {
    database.close();
    await database.delete();
  }
});

function createRandomNumbers(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state * 1103515245 + 12345) % 2 ** 31;
    return state % below;
  };
}

function createDevice(remote: InMemoryCardSyncRemote): Device {
  const database = new BenkyouDB(`random-${crypto.randomUUID()}`);
  openDatabases.push(database);
  return {
    database,
    sync: createCardSync({
      database,
      remote,
      images: createInMemoryCardImageRemote(),
      handlers: {
        chooseCardVersion: async () => 'local',
        chooseWritingVersion: async () => 'local',
        confirmDeletions: async () => true,
      },
    }),
  };
}

function createCard(id: string, word: string, updatedAt: number): Card {
  return {
    id,
    kind: 'vocabulary',
    content: {
      wordJa: word,
      definitionsEn: ['x'],
      images: [],
      exampleSentences: [],
    },
    updatedAt,
  };
}

function createReview(cardId: string, reviewedAt: number): SchedulingRow {
  const fsrs = serializeFsrs(createEmptyFsrsCard());
  return {
    id: `${cardId}:vocab_type_reading`,
    cardId,
    modeId: 'vocab_type_reading',
    fsrs: { ...fsrs, last_review: reviewedAt },
    due: fsrs.due + reviewedAt,
    updatedAt: reviewedAt,
  };
}

async function runRandomSession(seed: number) {
  const pickNumber = createRandomNumbers(seed);
  const remote = createInMemoryCardSyncRemote();
  const devices = [
    createDevice(remote),
    createDevice(remote),
    createDevice(remote),
  ];
  const addedIds: string[] = [];
  const deletedIds = new Set<string>();

  for (let step = 1; step <= 60; step++) {
    const device = devices[pickNumber(devices.length)];
    const cards = await device.database.cards.toArray();
    const action = pickNumber(10);
    if (action < 2 || cards.length === 0) {
      const id = `card-${seed}-${step}`;
      addedIds.push(id);
      await saveCardsForSync(
        [createCard(id, `語${step}`, step)],
        device.database,
      );
    } else if (action < 4) {
      const card = cards[pickNumber(cards.length)];
      await saveCardsForSync(
        [createCard(card.id, `直${step}`, step)],
        device.database,
      );
    } else if (action < 6) {
      const card = cards[pickNumber(cards.length)];
      await saveSchedulingRowsForSync(
        [createReview(card.id, step)],
        device.database,
      );
    } else if (action === 6) {
      const card = cards[pickNumber(cards.length)];
      deletedIds.add(card.id);
      await deleteCardForSync(card.id, device.database);
    } else if (action === 7) {
      remote.setOffline(!pickNumber(2));
    } else {
      await device.sync.syncNow().catch(() => {});
    }
  }

  remote.setOffline(false);
  for (let round = 0; round < 3; round++) {
    for (const device of devices) await device.sync.syncNow();
  }
  return { devices, addedIds, deletedIds, remote };
}

async function readDeviceState(device: Device) {
  const byId = <T extends { id: string }>(rows: T[]) =>
    rows.sort((a, b) => a.id.localeCompare(b.id));
  return {
    cards: byId(await device.database.cards.toArray()),
    scheduling: byId(await device.database.scheduling.toArray()),
  };
}

describe('card sync with random edits, reviews, deletes and outages', () => {
  const seeds = Array.from({ length: 25 }, (_, index) => index + 1);

  describe.each(seeds)('session %i', (seed) => {
    it('ends with every device the same and no card lost', async () => {
      const { devices, addedIds, deletedIds, remote } =
        await runRandomSession(seed);

      const [first, ...others] = await Promise.all(
        devices.map(readDeviceState),
      );
      for (const other of others) expect(other).toEqual(first);
      const presentIds = new Set(first.cards.map((card) => card.id));
      for (const id of addedIds) {
        if (!deletedIds.has(id)) expect(presentIds).toContain(id);
      }
      const liveCloudIds = [...remote.documents.cards.entries()]
        .filter(([, stored]) => !stored.deleted)
        .map(([id]) => id)
        .sort();
      expect(liveCloudIds).toEqual([...presentIds].sort());
    });
  });
});
