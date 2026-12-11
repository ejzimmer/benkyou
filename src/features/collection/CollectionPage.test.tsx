import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../lib/auth/AuthContext';
import { CardSyncProvider } from '../cardSync/CardSyncContext';
import { CollectionPage } from './CollectionPage';
import { DueCardCountProvider } from './DueCardCountProvider';
import { resetDatabase } from '../../test/db';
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
        <CardSyncProvider>
          <DueCardCountProvider>
            <Routes>
              <Route path="/" element={<CollectionPage />} />
              <Route path="/cards/new" element={<p>Add form</p>} />
            </Routes>
          </DueCardCountProvider>
        </CardSyncProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('CollectionPage', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  async function renderTwoCards() {
    await createVocabularyCard(vocab('猫'));
    await createVocabularyCard(vocab('犬'));
    renderAt('/');
    expect(
      await screen.findByRole('link', { name: /^\d+枚を復習する$/ }),
    ).toBeInTheDocument();
  }

  it('lists every card in one list', async () => {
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
      await createVocabularyCard(vocab('猫'));
      renderAt('/');

      const countingButton = screen.getByRole('button', { name: '復習する' });
      expect(countingButton).toHaveAttribute('aria-busy', 'true');
      expect(
        await screen.findByRole('link', { name: /^\d+枚を復習する$/ }),
      ).toBeInTheDocument();
      expect(countingButton).not.toBeInTheDocument();
    });
  });

  describe("clicking a card's leech badge", () => {
    it('clears every leeched mode of the card', async () => {
      const card = await createVocabularyCard(vocab('猫'));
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
