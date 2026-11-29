import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../lib/auth/AuthContext';
import { SyncProvider } from '../../lib/sync/SyncContext';
import { CardEditPage } from './CardEditPage';
import { resetDatabase } from '../../test/db';
import { db } from '../../lib/db/schema';
import { defaultGrammar, defaultVocabulary } from '../../services/cards';
import { CARD_KIND_LABELS } from '../../domain/types';

vi.mock('../../lib/firebase', () => ({
  getFirebaseApp: () => null,
  getFirestoreDb: () => null,
  isFirebaseConfigured: () => false,
}));

describe('CardEditPage load existing', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('fills vocabulary card from IndexedDB', async () => {
    const card = {
      id: 'card-1',
      deckId: 'deck-1',
      kind: 'vocabulary' as const,
      content: { ...defaultVocabulary(), wordJa: '猫', definitionsEn: ['cat'] },
      updatedAt: Date.now(),
    };
    await db.cards.put(card);

    render(
      <MemoryRouter initialEntries={['/decks/deck-1/cards/card-1']}>
        <AuthProvider>
          <SyncProvider>
            <Routes>
              <Route
                path="/decks/:deckId/cards/new"
                element={<CardEditPage />}
              />
              <Route
                path="/decks/:deckId/cards/:cardId"
                element={<CardEditPage />}
              />
            </Routes>
          </SyncProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('猫')).toBeInTheDocument();
    });
    expect(screen.queryByText(/カードが見つかりません/)).toBeNull();
  });

  it('shows not found when card belongs to another deck', async () => {
    await db.cards.put({
      id: 'card-1',
      deckId: 'deck-other',
      kind: 'vocabulary',
      content: { ...defaultVocabulary(), wordJa: '猫' },
      updatedAt: Date.now(),
    });

    render(
      <MemoryRouter initialEntries={['/decks/deck-1/cards/card-1']}>
        <AuthProvider>
          <SyncProvider>
            <Routes>
              <Route
                path="/decks/:deckId/cards/new"
                element={<CardEditPage />}
              />
              <Route
                path="/decks/:deckId/cards/:cardId"
                element={<CardEditPage />}
              />
            </Routes>
          </SyncProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/カードが見つかりません/)).toBeInTheDocument();
    });
  });

  it('converts an existing fill-in-the-blank card to vocabulary on save', async () => {
    const user = userEvent.setup();
    await db.cards.put({
      id: 'card-1',
      deckId: 'deck-1',
      kind: 'grammar',
      content: {
        ...defaultGrammar(),
        sentenceWithGap: '私は___です',
        construction: '学生',
        constructionReading: 'がくせい',
        translationEn: 'student',
        readings: { 学生: 'がくせい' },
        images: ['image-1'],
      },
      updatedAt: Date.now(),
    });

    render(
      <MemoryRouter initialEntries={['/decks/deck-1/cards/card-1']}>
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

    await waitFor(() => {
      expect(screen.getByDisplayValue('私は___です')).toBeInTheDocument();
    });
    await user.click(
      screen.getByRole('radio', { name: CARD_KIND_LABELS.vocabulary }),
    );

    expect(screen.getByLabelText('日本語で')).toHaveValue('学生');
    expect(screen.getByRole('textbox', { name: /^読み方$/ })).toHaveValue(
      'がくせい',
    );
    expect(screen.getByRole('textbox', { name: /^ふりがな$/ })).toHaveValue(
      '学生=がくせい',
    );
    expect(screen.getByLabelText('意味')).toHaveValue('student');
    expect(screen.getByLabelText('例文')).toHaveValue('私は___です');

    await user.click(screen.getByRole('button', { name: '保存' }));

    await waitFor(async () => {
      const card = await db.cards.get('card-1');
      expect(card?.kind).toBe('vocabulary');
      if (card?.kind !== 'vocabulary') return;
      expect(card.content.wordJa).toBe('学生');
      expect(card.content.reading).toBe('がくせい');
      expect(card.content.definitionsEn).toEqual(['student']);
      expect(card.content.exampleSentences).toEqual(['私は___です']);
      expect(card.content.images).toEqual(['image-1']);
    });
  });

  it('keeps the Furigana field empty and editable after converting a kana-only construction with per-cluster readings to vocabulary', async () => {
    const user = userEvent.setup();
    await db.cards.put({
      id: 'card-1',
      deckId: 'deck-1',
      kind: 'grammar',
      content: {
        ...defaultGrammar(),
        sentenceWithGap: '___です',
        construction: 'でも',
        constructionReadingParts: { で: 'で' },
        translationEn: 'but',
      },
      updatedAt: Date.now(),
    });

    render(
      <MemoryRouter initialEntries={['/decks/deck-1/cards/card-1']}>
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

    await waitFor(() => {
      expect(screen.getByDisplayValue('___です')).toBeInTheDocument();
    });
    await user.click(
      screen.getByRole('radio', { name: CARD_KIND_LABELS.vocabulary }),
    );

    // The kana-only construction's per-cluster reading is a tested-reading
    // concept, not furigana, so it isn't surfaced in the Furigana field —
    // that field stays empty and editable rather than getting stuck with
    // stray content leaked in from a different field.
    const furiganaField = screen.getByRole('textbox', { name: /^ふりがな$/ });
    expect(furiganaField).toHaveValue('');
    expect(furiganaField).toBeEnabled();
    await user.type(furiganaField, 'でも=でも');
    expect(furiganaField).toHaveValue('でも=でも');
  });

  it('keeps an in-progress type change when the card row is rewritten in the background (e.g. by sync)', async () => {
    const user = userEvent.setup();
    const original = {
      id: 'card-1',
      deckId: 'deck-1',
      kind: 'grammar' as const,
      content: {
        ...defaultGrammar(),
        sentenceWithGap: '私は___です',
        construction: '学生',
        translationEn: 'student',
      },
      updatedAt: Date.now(),
    };
    await db.cards.put(original);

    render(
      <MemoryRouter initialEntries={['/decks/deck-1/cards/card-1']}>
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

    await waitFor(() => {
      expect(screen.getByDisplayValue('私は___です')).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole('radio', { name: CARD_KIND_LABELS.vocabulary }),
    );
    expect(
      screen.getByRole('radio', { name: CARD_KIND_LABELS.vocabulary }),
    ).toBeChecked();

    // Simulate a background write to this exact row (e.g. a no-op sync pass)
    // happening while the user is still mid-edit.
    await db.cards.put({ ...original, updatedAt: Date.now() + 1 });

    // Give the live query time to re-emit and the hydration effect to run,
    // then confirm the in-progress type change wasn't reset back to "grammar".
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(
      screen.getByRole('radio', { name: CARD_KIND_LABELS.vocabulary }),
    ).toBeChecked();
  });
});
