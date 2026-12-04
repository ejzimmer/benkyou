import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDatabase } from '../test/db';
import { createDeck } from './decks';
import { createVocabularyCard } from './cards';
import { listDueItemsForAgent, listTroubleCardsForAgent } from './agentLocal';
import { db } from '../lib/db/schema';
import { deserializeFsrs, serializeFsrs } from '../lib/srs/schedule';

vi.mock('../lib/firebase', () => ({
  getFirebaseApp: () => null,
  getFirestoreDb: () => null,
  isFirebaseConfigured: () => false,
}));

vi.mock('../lib/sync/firestoreSync', () => ({
  pushLocalToRemote: vi.fn(),
  pullRemoteToLocal: vi.fn(),
  upsertDeckRemote: vi.fn(),
  upsertCardRemote: vi.fn(),
  upsertSchedulingRemote: vi.fn(),
}));

describe('agentLocal', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  async function createBookCard() {
    const deck = await createDeck('T');
    return createVocabularyCard(deck.id, {
      wordJa: '本',
      reading: 'ほん',
      definitionsEn: ['book'],
      images: [],
      exampleSentences: [],
    });
  }

  describe('listDueItemsForAgent', () => {
    it('includes a card whose scheduling is due', async () => {
      const card = await createBookCard();

      const due = await listDueItemsForAgent(
        Temporal.Now.instant().epochMilliseconds + 7 * 24 * 60 * 60 * 1000,
      );

      expect(due.map((d) => d.card.id)).toContain(card.id);
    });
  });

  describe('listTroubleCardsForAgent', () => {
    it('lists a card that has lapsed twice as high lapses', async () => {
      const card = await createBookCard();
      const [row] = await db.scheduling
        .where('cardId')
        .equals(card.id)
        .toArray();
      const fsrs = deserializeFsrs(row.fsrs);
      await db.scheduling.update(row.id, {
        fsrs: serializeFsrs({ ...fsrs, lapses: 2 }),
      });

      const trouble = await listTroubleCardsForAgent(10);

      expect(trouble).toEqual([
        expect.objectContaining({
          modeId: row.modeId,
          reason: 'high_lapses',
          lapses: 2,
        }),
      ]);
      expect(trouble[0].card.id).toBe(card.id);
    });
  });
});
