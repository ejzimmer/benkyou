import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultVocabulary } from './cards';
import { saveCard, deleteCard, mergeCards } from './cards';
import { db } from '../lib/db/schema';
import { resetDatabase } from '../test/db';
import {
  getSessionEditedCardIds,
  clearSessionEdits,
} from '../lib/sync/sessionEdits';
import type { Card } from '../domain/types';

vi.mock('../lib/firebase', () => ({
  getFirebaseApp: () => null,
  getFirestoreDb: () => null,
  isFirebaseConfigured: () => false,
}));

function vocabCard(id: string): Card {
  return {
    id,
    deckId: 'deck-1',
    kind: 'vocabulary',
    content: {
      ...createDefaultVocabulary(),
      wordJa: '猫',
      definitionsEn: ['cat'],
    },
    updatedAt: Temporal.Now.instant().epochMilliseconds,
  };
}

describe('session edit tracking', () => {
  beforeEach(async () => {
    await resetDatabase();
    clearSessionEdits();
  });

  describe('saveCard', () => {
    it('marks the card as edited this session', async () => {
      await saveCard(vocabCard('card-1'));
      expect(getSessionEditedCardIds()).toEqual(['card-1']);
    });
  });

  describe('deleteCard', () => {
    it('drops the card from the pending session edits', async () => {
      await saveCard(vocabCard('card-1'));
      expect(getSessionEditedCardIds()).toEqual(['card-1']);

      await deleteCard('card-1');

      expect(getSessionEditedCardIds()).toEqual([]);
    });

    it("keeps other cards' pending edits", async () => {
      await saveCard(vocabCard('card-1'));
      await saveCard(vocabCard('card-2'));

      await deleteCard('card-1');

      expect(getSessionEditedCardIds()).toEqual(['card-2']);
    });
  });

  describe('mergeCards', () => {
    it('leaves only the surviving card in the pending session edits', async () => {
      const target = vocabCard('card-target');
      const source = vocabCard('card-source');
      await db.cards.put(target);
      await db.cards.put(source);
      clearSessionEdits();

      await mergeCards(target, source);

      expect(getSessionEditedCardIds()).toEqual(['card-target']);
    });
  });
});
