import { beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase } from '../test/db';
import { createDeck } from './decks';
import { createVocabularyCard } from './cards';
import { db } from '../lib/db/schema';
import { buildCardsExport, createCardsExportFileName } from './exportCards';

function vocab(wordJa: string) {
  return { wordJa, definitionsEn: ['x'], images: [], exampleSentences: [] };
}

describe('buildCardsExport', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  describe('with cards on the device', () => {
    it('includes every card and every review schedule', async () => {
      const deck = await createDeck('A');
      await createVocabularyCard(deck.id, vocab('猫'));
      await createVocabularyCard(deck.id, vocab('犬'));

      const cardsExport = await buildCardsExport();

      expect(cardsExport.cards.map((card) => card.content)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ wordJa: '猫' }),
          expect.objectContaining({ wordJa: '犬' }),
        ]),
      );
      expect(cardsExport.scheduling).toEqual(await db.scheduling.toArray());
      expect(cardsExport.scheduling.length).toBeGreaterThan(0);
    });

    it('records when it was made', async () => {
      const exportedAt = Temporal.Instant.from('2026-12-08T04:00:00Z');

      const cardsExport = await buildCardsExport(exportedAt);

      expect(cardsExport.exportedAt).toBe('2026-12-08T04:00:00Z');
    });
  });
});

describe('createCardsExportFileName', () => {
  it('names the file after the day', () => {
    expect(
      createCardsExportFileName(Temporal.PlainDate.from('2026-12-08')),
    ).toBe('benkyou-cards-2026-12-08.json');
  });
});
