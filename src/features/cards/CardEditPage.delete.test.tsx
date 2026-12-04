import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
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

function renderExistingCardPage() {
  render(
    <MemoryRouter initialEntries={['/decks/deck-1/cards/card-1']}>
      <AuthProvider>
        <SyncProvider>
          <Routes>
            <Route path="/cards" element={<div>Home page</div>} />
            <Route
              path="/decks/:deckId/cards/:cardId"
              element={<CardEditPage />}
            />
          </Routes>
        </SyncProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('CardEditPage deleting a card', () => {
  beforeEach(async () => {
    await resetDatabase();
    await db.cards.put({
      id: 'card-1',
      deckId: 'deck-1',
      kind: 'vocabulary',
      content: {
        ...createDefaultVocabulary(),
        wordJa: '猫',
        definitionsEn: ['cat'],
      },
      updatedAt: Temporal.Now.instant().epochMilliseconds,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('for a new card', () => {
    it('has no delete button', async () => {
      render(
        <MemoryRouter initialEntries={['/decks/deck-1/cards/new']}>
          <AuthProvider>
            <SyncProvider>
              <Routes>
                <Route
                  path="/decks/:deckId/cards/new"
                  element={<CardEditPage />}
                />
              </Routes>
            </SyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      expect(
        await screen.findByRole('button', { name: '保存' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: '削除' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('for an existing card', () => {
    async function openDeleteDialog() {
      const user = userEvent.setup();
      renderExistingCardPage();
      await waitFor(() => {
        expect(screen.getByDisplayValue('猫')).toBeInTheDocument();
      });
      await user.click(screen.getByRole('button', { name: '削除' }));
      const dialog = screen.getByRole('dialog');
      expect(
        within(dialog).getByText('このカードを削除してもよろしいですか？'),
      ).toBeInTheDocument();
      return { user, dialog };
    }

    describe('when deleting is confirmed', () => {
      it('deletes the card and navigates back', async () => {
        const { user, dialog } = await openDeleteDialog();

        await user.click(within(dialog).getByRole('button', { name: '削除' }));

        await waitFor(async () => {
          expect(await db.cards.get('card-1')).toBeUndefined();
        });
        expect(await screen.findByText('Home page')).toBeInTheDocument();
      });
    });

    describe('when deleting is cancelled', () => {
      it('closes the dialog and keeps the card', async () => {
        const { user, dialog } = await openDeleteDialog();

        await user.click(
          within(dialog).getByRole('button', { name: 'キャンセル' }),
        );

        expect(dialog).not.toBeInTheDocument();
        expect(screen.getByDisplayValue('猫')).toBeInTheDocument();
        expect(await db.cards.get('card-1')).toBeDefined();
      });
    });
  });
});
