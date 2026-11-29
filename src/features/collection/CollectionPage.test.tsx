import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../lib/auth/AuthContext';
import { SyncProvider } from '../../lib/sync/SyncContext';
import { CollectionPage } from './CollectionPage';
import { NewCardRedirect } from './NewCardRedirect';
import { DueCardCountProvider } from './DueCardCountProvider';
import { resetDatabase } from '../../test/db';
import { createDeck, DEFAULT_DECK_NAME } from '../../services/decks';
import { createVocabularyCard, markLeech } from '../../services/cards';
import { db } from '../../lib/db/schema';

vi.mock('../../lib/firebase', () => ({
  getFirebaseApp: () => null,
  getFirestoreDb: () => null,
  isFirebaseConfigured: () => false,
}));

function vocab(wordJa: string) {
  return { wordJa, definitionsEn: ['x'], images: [], exampleSentences: [] };
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <SyncProvider>
          <DueCardCountProvider>
            <Routes>
              <Route path="/" element={<CollectionPage />} />
              <Route path="/cards/new" element={<NewCardRedirect />} />
              <Route
                path="/decks/:deckId/cards/new"
                element={<p>Add form</p>}
              />
            </Routes>
          </DueCardCountProvider>
        </SyncProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('CollectionPage', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  async function renderTwoCards() {
    const a = await createDeck('A');
    const b = await createDeck('B');
    await createVocabularyCard(a.id, vocab('猫'));
    await createVocabularyCard(b.id, vocab('犬'));
    renderAt('/');
    expect(
      await screen.findByRole('link', { name: /^\d+枚を復習する$/ }),
    ).toBeInTheDocument();
  }

  it('lists cards from every deck in one list', async () => {
    await renderTwoCards();

    expect(await screen.findByText('猫')).toBeInTheDocument();
    expect(screen.getByText('犬')).toBeInTheDocument();
  });

  describe('searching', () => {
    it('shows only the matching cards', async () => {
      await renderTwoCards();
      const dog = await screen.findByText('犬');

      await userEvent.type(
        screen.getByRole('searchbox', { name: 'カードを探す' }),
        '猫',
      );

      await waitFor(() => expect(dog).not.toBeInTheDocument());
      expect(screen.getByText('猫')).toBeInTheDocument();
    });
  });

  describe('while the due cards are being counted', () => {
    it('shows a busy review button', async () => {
      const deck = await createDeck('A');
      await createVocabularyCard(deck.id, vocab('猫'));
      renderAt('/');

      const countingButton = screen.getByRole('button', { name: '復習する' });
      expect(countingButton).toHaveAttribute('aria-busy', 'true');
      expect(
        await screen.findByRole('link', { name: /^\d+枚を復習する$/ }),
      ).toBeInTheDocument();
      expect(countingButton).not.toBeInTheDocument();
    });
  });

  describe('adding a card when there are no decks', () => {
    it('creates one default deck for it', async () => {
      renderAt('/cards/new');

      await waitFor(() =>
        expect(screen.getByText('Add form')).toBeInTheDocument(),
      );
      const decks = await db.decks.toArray();
      expect(decks.map((d) => d.name)).toEqual([DEFAULT_DECK_NAME]);
    });
  });

  describe("clicking a card's leech badge", () => {
    it('clears every leeched mode of the card', async () => {
      const deck = await createDeck('A');
      const card = await createVocabularyCard(deck.id, vocab('猫'));
      const rows = await db.scheduling
        .where('cardId')
        .equals(card.id)
        .toArray();
      for (const r of rows) await markLeech(card.id, r.modeId);
      renderAt('/');

      await userEvent.click(
        await screen.findByRole('button', { name: 'リーチを解除' }),
      );

      await waitFor(async () => {
        const after = await db.scheduling
          .where('cardId')
          .equals(card.id)
          .toArray();
        expect(after.some((r) => r.isLeech)).toBe(false);
      });
    });
  });
});
