import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../lib/auth/AuthContext';
import { SyncProvider } from '../../lib/sync/SyncContext';
import { CardEditPage } from './CardEditPage';
import { resetDatabase } from '../../test/db';
import { db } from '../../lib/db/schema';
import { createDefaultVocabulary } from '../../services/cards';

vi.mock('../../lib/firebase', () => ({
  getFirebaseApp: () => null,
  getFirestoreDb: () => null,
  isFirebaseConfigured: () => false,
}));

function renderNewCardPage() {
  render(
    <MemoryRouter initialEntries={['/decks/deck-1/cards/new']}>
      <AuthProvider>
        <SyncProvider>
          <Routes>
            <Route path="/decks/:deckId/cards/new" element={<CardEditPage />} />
            <Route path="/" element={<div>Home page</div>} />
          </Routes>
        </SyncProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('CardEditPage duplicate warning', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  describe('when another card has the same word', () => {
    it('warns, linking to that card, and still saves', async () => {
      await db.cards.put({
        id: 'existing-card',
        deckId: 'deck-2',
        kind: 'vocabulary',
        content: {
          ...createDefaultVocabulary(),
          wordJa: '猫',
          definitionsEn: ['cat'],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
      });

      const user = userEvent.setup();
      renderNewCardPage();

      await user.type(screen.getByLabelText('日本語で'), '猫');

      const warning = await screen.findByText(
        (_, el) =>
          el?.tagName === 'P' &&
          /日本語の単語を持つカードが既に1件あります（cat）。.*重複カードとして保存/.test(
            el.textContent ?? '',
          ),
      );
      // Links to the matching card in a new tab, so the draft survives.
      const link = within(warning).getByRole('link', { name: 'cat' });
      expect(link).toHaveAttribute('href', '/decks/deck-2/cards/existing-card');
      expect(link).toHaveAttribute('target', '_blank');

      await user.type(screen.getByLabelText('意味'), 'cat');
      await user.click(screen.getByRole('button', { name: '保存' }));

      // Saving a new card clears the form for the next one rather than
      // navigating away, so that's what marks `onSubmit` as finished. Waiting
      // for it (rather than only for the card to land in Dexie) keeps the
      // save's tail from running on into the environment teardown.
      await waitFor(() => {
        expect(screen.getByLabelText('日本語で')).toHaveValue('');
      });

      await waitFor(async () => {
        const cards = await db.cards.toArray();
        expect(cards).toHaveLength(2);
        expect(
          cards.some(
            (card) =>
              card.deckId === 'deck-1' &&
              card.kind === 'vocabulary' &&
              card.content.wordJa === '猫',
          ),
        ).toBe(true);
      });
    });
  });
});
