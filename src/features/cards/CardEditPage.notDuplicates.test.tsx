import { beforeEach, describe, expect, it, vi } from 'vitest';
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

async function seedPair() {
  await db.cards.bulkPut([
    {
      id: 'card-1',
      deckId: 'deck-1',
      kind: 'vocabulary',
      content: {
        ...createDefaultVocabulary(),
        wordJa: '結論',
        definitionsEn: ['conclusion'],
      },
      updatedAt: Temporal.Now.instant().epochMilliseconds,
    },
    {
      id: 'card-2',
      deckId: 'deck-1',
      kind: 'vocabulary',
      content: {
        ...createDefaultVocabulary(),
        wordJa: '結論に至る',
        definitionsEn: ['come to a conclusion'],
      },
      updatedAt: Temporal.Now.instant().epochMilliseconds,
    },
  ]);
}

describe('CardEditPage marking cards as not duplicates', () => {
  beforeEach(async () => {
    await resetDatabase();
    await seedPair();
  });

  describe('for a pair with no verdict yet', () => {
    it('starts with neither side picked, and saves a 違う on both cards', async () => {
      const user = userEvent.setup();
      renderEditPage('deck-1', 'card-1');

      await user.click(
        await screen.findByRole('button', { name: '重複カード見せる' }),
      );
      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByRole('radio', { name: '同じ' }),
      ).not.toBeChecked();
      expect(
        within(dialog).getByRole('radio', { name: '違う' }),
      ).not.toBeChecked();
      // 保存 is never disabled; it just has nothing to write yet.
      expect(
        within(dialog).getByRole('button', { name: '保存' }),
      ).toBeEnabled();

      await user.click(within(dialog).getByRole('radio', { name: '違う' }));
      // Picking is only a draft: nothing is written until 保存.
      expect((await db.cards.get('card-1'))?.notDuplicateOf).toBeUndefined();
      await user.click(within(dialog).getByRole('button', { name: '保存' }));

      await waitFor(() => {
        expect(dialog).not.toBeInTheDocument();
      });
      expect((await db.cards.get('card-1'))?.notDuplicateOf).toEqual([
        'card-2',
      ]);
      expect((await db.cards.get('card-2'))?.notDuplicateOf).toEqual([
        'card-1',
      ]);
    });

    it('closes without writing anything when saved with nothing picked', async () => {
      const user = userEvent.setup();
      renderEditPage('deck-1', 'card-1');

      await user.click(
        await screen.findByRole('button', { name: '重複カード見せる' }),
      );
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: '保存' }));

      expect(dialog).not.toBeInTheDocument();
      expect((await db.cards.get('card-1'))?.notDuplicateOf).toBeUndefined();
      expect(await db.cards.get('card-2')).toBeDefined();
    });

    it("closes without writing anything when the picks aren't saved", async () => {
      const user = userEvent.setup();
      renderEditPage('deck-1', 'card-1');

      await user.click(
        await screen.findByRole('button', { name: '重複カード見せる' }),
      );
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('radio', { name: '違う' }));
      await user.click(within(dialog).getByRole('button', { name: '閉じる' }));

      expect(dialog).not.toBeInTheDocument();
      expect((await db.cards.get('card-1'))?.notDuplicateOf).toBeUndefined();
    });
  });

  describe('for a pair already marked 違う', () => {
    it('shows the match with 違う already picked', async () => {
      await db.cards.update('card-1', { notDuplicateOf: ['card-2'] });

      const user = userEvent.setup();
      renderEditPage('deck-1', 'card-1');

      // Still reachable after a dismissal, so the verdict stays changeable.
      await user.click(
        await screen.findByRole('button', { name: '重複カード見せる' }),
      );

      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByRole('radio', { name: '違う' })).toBeChecked();
      expect(
        within(dialog).getByRole('radio', { name: '同じ' }),
      ).not.toBeChecked();
    });

    it('honours a verdict recorded only on the other card', async () => {
      // Same headword both ways, so each card is a candidate duplicate of the
      // other, but only card-3 carries the verdict.
      await db.cards.put({
        id: 'card-3',
        deckId: 'deck-1',
        kind: 'vocabulary',
        content: {
          ...createDefaultVocabulary(),
          wordJa: '結論',
          definitionsEn: ['conclusion, again'],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
        notDuplicateOf: ['card-1'],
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
      // card-3 shows as already answered 違う, card-2 is still unanswered.
      const rows = within(dialog).getAllByRole('listitem');
      expect(rows).toHaveLength(2);
      const row3 = rows.find((row) =>
        within(row).queryByRole('link', { name: '結論' }),
      )!;
      const row2 = rows.find((row) =>
        within(row).queryByRole('link', { name: '結論に至る' }),
      )!;
      expect(within(row3).getByRole('radio', { name: '違う' })).toBeChecked();
      expect(
        within(row2).getByRole('radio', { name: '違う' }),
      ).not.toBeChecked();
      expect(
        within(row2).getByRole('radio', { name: '同じ' }),
      ).not.toBeChecked();
    });

    it('keeps the verdict when a word card is saved from the edit form', async () => {
      await db.cards.update('card-1', { notDuplicateOf: ['card-2'] });

      const user = userEvent.setup();
      renderEditPage('deck-1', 'card-1');

      await waitFor(() => {
        expect(screen.getByDisplayValue('結論')).toBeInTheDocument();
      });
      await user.type(screen.getByLabelText('日本語で'), '！');
      await user.click(screen.getByRole('button', { name: '保存' }));

      await waitFor(async () => {
        expect((await db.cards.get('card-1'))?.content).toMatchObject({
          wordJa: '結論！',
        });
      });
      expect((await db.cards.get('card-1'))?.notDuplicateOf).toEqual([
        'card-2',
      ]);
    });

    it("keeps the target's verdicts when a duplicate is merged in", async () => {
      await db.cards.put({
        id: 'card-3',
        deckId: 'deck-1',
        kind: 'vocabulary',
        content: {
          ...createDefaultVocabulary(),
          wordJa: '結論',
          definitionsEn: ['conclusion, again'],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
      });
      await db.cards.update('card-1', { notDuplicateOf: ['card-3'] });

      const user = userEvent.setup();
      renderEditPage('deck-1', 'card-1');

      await user.click(
        await screen.findByRole('button', { name: '重複カード見せる' }),
      );
      const dialog = await screen.findByRole('dialog');
      const row2 = within(dialog)
        .getAllByRole('listitem')
        .find((row) =>
          within(row).queryByRole('link', { name: '結論に至る' }),
        )!;
      await user.click(within(row2).getByRole('radio', { name: '同じ' }));
      await user.click(within(dialog).getByRole('button', { name: '保存' }));

      await waitFor(async () => {
        expect(await db.cards.get('card-2')).toBeUndefined();
      });
      expect((await db.cards.get('card-1'))?.notDuplicateOf).toEqual([
        'card-3',
      ]);
    });

    it('keeps the verdict when a gap card is saved from the edit form', async () => {
      await db.cards.put({
        id: 'card-4',
        deckId: 'deck-1',
        kind: 'grammar',
        content: {
          sentenceWithGap: '彼は___に至った',
          gapMarker: '___',
          construction: '結論',
          translationEn: 'He reached a conclusion',
          readings: {},
          images: [],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
        notDuplicateOf: ['card-1'],
      });

      const user = userEvent.setup();
      renderEditPage('deck-1', 'card-4');

      await waitFor(() => {
        expect(screen.getByDisplayValue('結論')).toBeInTheDocument();
      });
      await user.type(screen.getByLabelText('答え'), '！');
      await user.click(screen.getByRole('button', { name: '保存' }));

      await waitFor(async () => {
        const saved = await db.cards.get('card-4');
        expect(saved?.kind === 'grammar' && saved.content.construction).toBe(
          '結論！',
        );
      });
      expect((await db.cards.get('card-4'))?.notDuplicateOf).toEqual([
        'card-1',
      ]);
    });
  });
});
