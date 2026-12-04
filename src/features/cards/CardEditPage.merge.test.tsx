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

function renderEditPage(deckId: string, cardId: string) {
  render(
    <MemoryRouter initialEntries={[`/decks/${deckId}/cards/${cardId}`]}>
      <AuthProvider>
        <SyncProvider>
          <Routes>
            <Route path="/" element={<div>Home page</div>} />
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

describe('CardEditPage finding duplicates', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  describe('when another card contains the word', () => {
    it('lists it and merges it in when saved as 同じ', async () => {
      await db.cards.put({
        id: 'card-1',
        deckId: 'deck-1',
        kind: 'vocabulary',
        content: {
          ...createDefaultVocabulary(),
          wordJa: '結論',
          definitionsEn: ['conclusion'],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
      });
      await db.cards.put({
        id: 'card-2',
        deckId: 'deck-1',
        kind: 'vocabulary',
        content: {
          ...createDefaultVocabulary(),
          wordJa: '結論に至る',
          definitionsEn: ['come to a conclusion'],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
      });

      const user = userEvent.setup();
      renderEditPage('deck-1', 'card-1');

      await waitFor(() => {
        expect(screen.getByDisplayValue('結論')).toBeInTheDocument();
      });

      await user.click(
        await screen.findByRole('button', { name: '重複カード見せる' }),
      );

      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByRole('link', { name: '結論に至る' }),
      ).toBeInTheDocument();

      // Choosing 同じ alone changes nothing until it's saved.
      await user.click(within(dialog).getByRole('radio', { name: '同じ' }));
      expect(await db.cards.get('card-2')).toBeDefined();
      await user.click(within(dialog).getByRole('button', { name: '保存' }));

      await waitFor(() => {
        expect(dialog).not.toBeInTheDocument();
      });

      await waitFor(() => {
        expect(screen.getByLabelText('意味')).toHaveValue(
          'conclusion; come to a conclusion',
        );
      });

      await waitFor(async () => {
        expect(await db.cards.get('card-2')).toBeUndefined();
        const merged = await db.cards.get('card-1');
        expect(merged?.kind).toBe('vocabulary');
        if (merged?.kind !== 'vocabulary') return;
        expect(merged.content.definitionsEn).toEqual([
          'conclusion',
          'come to a conclusion',
        ]);
      });
    });

    it('keeps both a whole-word reading and merged per-cluster readings', async () => {
      await db.cards.put({
        id: 'card-1',
        deckId: 'deck-1',
        kind: 'vocabulary',
        content: {
          ...createDefaultVocabulary(),
          wordJa: '結論に至る',
          reading: 'けつろんにいたる',
          definitionsEn: ['conclusion'],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
      });
      await db.cards.put({
        id: 'card-2',
        deckId: 'deck-1',
        kind: 'vocabulary',
        content: {
          ...createDefaultVocabulary(),
          wordJa: '結論に至る',
          readingParts: { 結論: 'けつろん', 至る: 'いたる' },
          definitionsEn: ['arrive at a conclusion'],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
      });

      const user = userEvent.setup();
      renderEditPage('deck-1', 'card-1');

      await waitFor(() => {
        expect(screen.getByDisplayValue('結論に至る')).toBeInTheDocument();
      });

      await user.click(
        await screen.findByRole('button', { name: '重複カード見せる' }),
      );
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('radio', { name: '同じ' }));
      await user.click(within(dialog).getByRole('button', { name: '保存' }));

      await waitFor(() => {
        expect(dialog).not.toBeInTheDocument();
      });

      // The whole-word reading survived the merge and shows in the Reading
      // field...
      expect(screen.getByRole('textbox', { name: /^読み方$/ })).toHaveValue(
        'けつろんにいたる',
      );

      // ...and the per-cluster readings survived alongside it in the
      // underlying data, even though this field doesn't surface them (the UI
      // has never offered a way to author multi-cluster readings directly).
      await waitFor(async () => {
        const merged = await db.cards.get('card-1');
        expect(merged?.kind).toBe('vocabulary');
        if (merged?.kind !== 'vocabulary') return;
        expect(merged.content.readingParts).toEqual({
          結論: 'けつろん',
          至る: 'いたる',
        });
      });
    });
  });

  describe('when no other card matches', () => {
    it('has no duplicates button', async () => {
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

      renderEditPage('deck-1', 'card-1');

      await waitFor(() => {
        expect(screen.getByDisplayValue('猫')).toBeInTheDocument();
      });

      // The duplicates button sits in the same toolbar as delete.
      expect(
        await screen.findByRole('button', { name: '削除' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: '重複カード見せる' }),
      ).not.toBeInTheDocument();
    });
  });
});
