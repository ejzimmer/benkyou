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

function wrapVocab() {
  return (
    <MemoryRouter initialEntries={['/decks/d1/cards/new?vocab=1']}>
      <AuthProvider>
        <CardSyncProvider>
          <Routes>
            <Route path="/decks/:deckId/cards/new" element={<CardEditPage />} />
          </Routes>
        </CardSyncProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('CardEditPage reading and furigana fields on a word card', () => {
  it('keeps a whole-word reading and furigana lines side by side', async () => {
    const user = userEvent.setup();
    render(wrapVocab());

    await user.type(screen.getByLabelText('日本語で'), '結論に至る');
    await user.type(
      screen.getByRole('textbox', { name: /^読み方$/ }),
      'けつろんにいたる',
    );
    await user.type(
      screen.getByRole('textbox', { name: /^ふりがな$/ }),
      '至=いた',
    );

    expect(screen.getByRole('textbox', { name: /^読み方$/ })).toHaveValue(
      'けつろんにいたる',
    );
    expect(screen.getByRole('textbox', { name: /^ふりがな$/ })).toHaveValue(
      '至=いた',
    );
  });

  describe('when the word becomes kana-only', () => {
    it('clears the reading and keeps the furigana', async () => {
      const user = userEvent.setup();
      render(wrapVocab());

      const wordInput = screen.getByLabelText('日本語で');
      await user.type(wordInput, '猫');
      await user.type(
        screen.getByRole('textbox', { name: /^読み方$/ }),
        'ねこ',
      );
      await user.type(
        screen.getByRole('textbox', { name: /^ふりがな$/ }),
        '猫=ねこ',
      );

      await user.clear(wordInput);
      await user.type(wordInput, 'ねこちゃん');

      // The 猫 furigana line is unused now, but removing it is left to the
      // author.
      expect(screen.getByRole('textbox', { name: /^読み方$/ })).toHaveValue('');
      expect(screen.getByRole('textbox', { name: /^ふりがな$/ })).toHaveValue(
        '猫=ねこ',
      );
    });
  });
});
