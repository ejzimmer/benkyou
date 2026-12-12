import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../lib/auth/AuthContext';
import { CardSyncProvider } from '../cardSync/CardSyncContext';
import { db } from '../../lib/db/schema';
import { resetDatabase } from '../../test/db';
import { CardEditPage } from './CardEditPage';
import { CARD_KIND_LABELS } from '../../domain/types';

vi.mock('../../lib/firebase', () => ({
  getFirebaseApp: () => null,
  getFirestoreDb: () => null,
  isFirebaseConfigured: () => false,
}));

function renderNewCardPage() {
  render(
    <MemoryRouter initialEntries={['/decks/deck-1/cards/new']}>
      <AuthProvider>
        <CardSyncProvider>
          <Routes>
            <Route path="/decks/:deckId/cards/new" element={<CardEditPage />} />
          </Routes>
        </CardSyncProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('CardEditPage creating a card', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  describe('switching card type', () => {
    it('leaves typed text in the same fields', async () => {
      const user = userEvent.setup();
      renderNewCardPage();

      await user.type(screen.getByLabelText('日本語で'), '雰囲気');
      await user.type(screen.getByLabelText('意味'), 'atmosphere');
      await user.click(
        screen.getByRole('radio', { name: CARD_KIND_LABELS.grammar }),
      );

      expect(screen.getByLabelText('問題文')).toHaveValue('雰囲気');
      expect(screen.getByLabelText('答え')).toHaveValue('');
      expect(screen.getByLabelText('意味')).toHaveValue('atmosphere');

      await user.click(
        screen.getByRole('radio', { name: CARD_KIND_LABELS.vocabulary }),
      );
      expect(screen.getByLabelText('日本語で')).toHaveValue('雰囲気');
      expect(screen.getByLabelText('例文')).toHaveValue('');
    });
  });

  describe('typing a reading in romaji', () => {
    it('converts it to hiragana, fixing a trailing n on save', async () => {
      const user = userEvent.setup();
      renderNewCardPage();

      await user.type(screen.getByLabelText('日本語で'), '勉強');
      const reading = screen.getByRole('textbox', { name: /^読み方$/ });
      await user.type(reading, 'benkyou');
      expect(reading).toHaveValue('べんきょう');

      await user.clear(reading);
      await user.type(reading, 'sen');
      expect(reading).toHaveValue('せn');

      await user.type(screen.getByLabelText('意味'), 'thousand');
      await user.click(screen.getByRole('button', { name: '保存' }));

      await waitFor(async () => {
        expect(await db.cards.count()).toBe(1);
      });
      const [card] = await db.cards.toArray();
      if (!card || card.kind !== 'vocabulary') {
        throw new Error('Expected a saved vocabulary card');
      }
      expect(card.content.reading).toBe('せん');
    });
  });

  describe('saving', () => {
    it('clears the form, ready for the next card', async () => {
      const user = userEvent.setup();
      renderNewCardPage();

      await user.type(screen.getByLabelText('日本語で'), '猫');
      await user.type(
        screen.getByRole('textbox', { name: /^読み方$/ }),
        'ねこ',
      );
      await user.type(screen.getByLabelText('意味'), 'cat');
      await user.click(screen.getByRole('button', { name: '保存' }));

      await waitFor(async () => {
        expect(await db.cards.count()).toBe(1);
      });
      const [card] = await db.cards.toArray();
      if (!card || card.kind !== 'vocabulary') {
        throw new Error('Expected a saved vocabulary card');
      }
      expect(card.content.wordJa).toBe('猫');

      expect(
        screen.getByRole('heading', { name: '新規カード' }),
      ).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.getByLabelText('日本語で')).toHaveValue('');
      });
      expect(screen.getByRole('textbox', { name: /^読み方$/ })).toHaveValue('');
      expect(screen.getByLabelText('意味')).toHaveValue('');
      expect(screen.getByLabelText('日本語で')).toHaveFocus();
    });

    it('saves confused words entered one per line', async () => {
      const user = userEvent.setup();
      renderNewCardPage();

      await user.type(screen.getByLabelText('日本語で'), '細い');
      await user.type(screen.getByLabelText('意味'), 'thin');
      await user.type(
        screen.getByLabelText('紛らわしい言葉'),
        '痩せる{Enter}やせる',
      );
      await user.click(screen.getByRole('button', { name: '保存' }));

      await waitFor(async () => {
        expect(await db.cards.count()).toBe(1);
      });
      const [card] = await db.cards.toArray();
      if (!card || card.kind !== 'vocabulary') {
        throw new Error('Expected a saved vocabulary card');
      }
      expect(card.content.confusedWith).toEqual(['痩せる', 'やせる']);
    });
  });
});
