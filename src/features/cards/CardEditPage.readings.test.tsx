import type React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../lib/auth/AuthContext';
import { CardSyncProvider } from '../cardSync/CardSyncContext';
import { CardEditPage } from './CardEditPage';

vi.mock('../../lib/firebase', () => ({
  getFirebaseApp: () => null,
  getFirestoreDb: () => null,
  isFirebaseConfigured: () => false,
}));

vi.mock('../../lib/sync/firestoreSync', () => ({
  upsertDeckRemote: vi.fn(),
  upsertCardRemote: vi.fn(),
  upsertSchedulingRemote: vi.fn(),
}));

function wrap(ui: React.JSX.Element) {
  return (
    <MemoryRouter initialEntries={['/decks/d1/cards/new?vocab=0']}>
      <AuthProvider>
        <CardSyncProvider>
          <Routes>
            <Route path="/decks/:deckId/cards/new" element={ui} />
          </Routes>
        </CardSyncProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('CardEditPage typing furigana', () => {
  describe('on a gap card', () => {
    it('keeps every keystroke, before and after the =', async () => {
      const user = userEvent.setup();
      render(wrap(<CardEditPage />));

      const ta = screen.getByRole('textbox', { name: /^ふりがな$/ });
      await user.type(ta, '私');
      expect(ta).toHaveValue('私');
      await user.type(ta, '=');
      expect(ta).toHaveValue('私=');
      await user.type(ta, 'わたし');
      expect(ta).toHaveValue('私=わたし');
    });
  });

  describe('on a word card', () => {
    it('keeps every keystroke, before and after the =', async () => {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={['/decks/d1/cards/new']}>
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
        </MemoryRouter>,
      );

      const ta = screen.getByRole('textbox', { name: /^ふりがな$/ });
      await user.type(ta, '大好き');
      expect(ta).toHaveValue('大好き');
      await user.type(ta, '=');
      expect(ta).toHaveValue('大好き=');
      await user.type(ta, 'だいすき');
      expect(ta).toHaveValue('大好き=だいすき');
    });
  });
});
