import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetDatabase } from '../../test/db';
import { createDeck } from '../../services/decks';
import { createVocabularyCard } from '../../services/cards';
import { ExportCardsButton } from './ExportCardsButton';

describe('ExportCardsButton', () => {
  beforeEach(async () => {
    await resetDatabase();
    const deck = await createDeck('A');
    await createVocabularyCard(deck.id, {
      wordJa: '猫',
      definitionsEn: ['cat'],
      images: [],
      exampleSentences: [],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('when clicked', () => {
    it('downloads the cards as a dated JSON file', async () => {
      let exportedFile: Blob | undefined;
      URL.createObjectURL = vi.fn((file: Blob) => {
        exportedFile = file;
        return 'blob:export';
      });
      URL.revokeObjectURL = vi.fn();
      const downloads: string[] = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
        function (this: HTMLAnchorElement) {
          downloads.push(this.download);
        },
      );
      render(<ExportCardsButton />);

      await userEvent.click(
        screen.getByRole('button', { name: 'カードを書き出す' }),
      );

      await waitFor(() => expect(downloads).toHaveLength(1));
      expect(downloads[0]).toMatch(/^benkyou-cards-\d{4}-\d{2}-\d{2}\.json$/);
      const exported = JSON.parse(
        new TextDecoder().decode(await exportedFile!.arrayBuffer()),
      );
      expect(exported.cards[0].content.wordJa).toBe('猫');
    });

    describe('and the download fails', () => {
      it('says the export failed', async () => {
        URL.createObjectURL = vi.fn(() => {
          throw new Error('no blob URLs');
        });
        vi.spyOn(console, 'error').mockImplementation(() => {});
        render(<ExportCardsButton />);

        await userEvent.click(
          screen.getByRole('button', { name: 'カードを書き出す' }),
        );

        expect(await screen.findByRole('alert')).toHaveTextContent(
          '書き出せませんでした。',
        );
      });
    });
  });
});
