import { StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../lib/auth/AuthContext';
import { CardSyncProvider } from '../cardSync/CardSyncContext';
import { CardEditPage } from './CardEditPage';
import { resetDatabase } from '../../test/db';
import { db } from '../../lib/db/schema';

vi.mock('../../lib/firebase', () => ({
  getFirebaseApp: () => null,
  getFirestoreDb: () => null,
  isFirebaseConfigured: () => false,
}));

describe('CardEditPage under StrictMode', () => {
  describe('saving a new word card', () => {
    it('saves its reading and furigana', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      render(
        <StrictMode>
          <MemoryRouter initialEntries={['/decks/deck-1/cards/new']}>
            <AuthProvider>
              <CardSyncProvider>
                <Routes>
                  <Route
                    path="/decks/:deckId/cards/new"
                    element={<CardEditPage />}
                  />
                </Routes>
              </CardSyncProvider>
            </AuthProvider>
          </MemoryRouter>
        </StrictMode>,
      );

      const wordInput = await screen.findByLabelText('日本語で');
      await user.type(wordInput, '猫');

      const readingInput = screen.getByRole('textbox', { name: /^読み方$/ });
      await user.type(readingInput, 'ねこ');

      const furiganaTa = screen.getByRole('textbox', { name: /^ふりがな$/ });
      await user.type(furiganaTa, '猫=ねこ');

      await waitFor(() => {
        expect(readingInput).toHaveValue('ねこ');
        expect(furiganaTa).toHaveValue('猫=ねこ');
      });

      const meaningTa = screen.getByLabelText('意味');
      await user.type(meaningTa, 'cat');

      const saveBtn = screen.getByRole('button', { name: '保存' });
      await user.click(saveBtn);

      // Saving a new card clears the form for the next one, which is the last
      // thing `onSubmit` does — wait for that rather than only for the card to
      // land in Dexie, so the save's tail can't run on into the teardown.
      await waitFor(() => {
        expect(wordInput).toHaveValue('');
      });

      await waitFor(async () => {
        const cards = await db.cards.toArray();
        expect(cards.length).toBe(1);
        const [card] = cards;
        if (card?.kind !== 'vocabulary') {
          throw new Error('Expected a saved vocabulary card');
        }
        expect(card.content.reading).toBe('ねこ');
        expect(card.content.readings).toEqual({ 猫: 'ねこ' });
      });
    });
  });
});
