import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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

vi.mock('../../ui/CardImage', () => ({
  CardImage: ({ mediaId }: { mediaId: string }) => (
    <div data-testid="card-image" data-mediaid={mediaId} />
  ),
}));

function renderExistingCardPage() {
  render(
    <MemoryRouter initialEntries={['/decks/deck-1/cards/card-1']}>
      <AuthProvider>
        <SyncProvider>
          <Routes>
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

describe('CardEditPage removing an image', () => {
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
        images: ['media-1'],
      },
      updatedAt: Temporal.Now.instant().epochMilliseconds,
    });
    await db.media.put({
      id: 'media-1',
      blob: new Blob(['fake'], { type: 'image/png' }),
      mimeType: 'image/png',
      updatedAt: Temporal.Now.instant().epochMilliseconds,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('used only by this card', () => {
    it('removes it from the card and deletes its blob', async () => {
      const user = userEvent.setup();
      renderExistingCardPage();

      await waitFor(() => {
        expect(screen.getByDisplayValue('猫')).toBeInTheDocument();
      });

      const removeButton = await screen.findByRole('button', {
        name: /画像を削除/,
      });
      await user.click(removeButton);

      await waitFor(() => {
        expect(removeButton).not.toBeInTheDocument();
      });

      await waitFor(async () => {
        expect(await db.media.get('media-1')).toBeUndefined();
      });

      const tombstone = await db.tombstones.get('media:media-1');
      expect(tombstone?.entityType).toBe('media');
      expect(tombstone?.entityId).toBe('media-1');

      const savedCard = await db.cards.get('card-1');
      expect(savedCard?.content.images).toEqual([]);
    });
  });

  describe('also used by another card', () => {
    it('removes it from this card but keeps the blob', async () => {
      await db.cards.put({
        id: 'card-2',
        deckId: 'deck-1',
        kind: 'vocabulary',
        content: {
          ...createDefaultVocabulary(),
          wordJa: '犬',
          definitionsEn: ['dog'],
          images: ['media-1'],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
      });

      const user = userEvent.setup();
      renderExistingCardPage();

      await waitFor(() => {
        expect(screen.getByDisplayValue('猫')).toBeInTheDocument();
      });
      await user.click(screen.getByRole('button', { name: /画像を削除/ }));

      await waitFor(async () => {
        const savedCard = await db.cards.get('card-1');
        expect(savedCard?.content.images).toEqual([]);
      });

      expect(await db.media.get('media-1')).toBeDefined();
      expect(await db.tombstones.get('media:media-1')).toBeUndefined();
      const other = await db.cards.get('card-2');
      expect(other?.content.images).toEqual(['media-1']);
    });
  });
});
