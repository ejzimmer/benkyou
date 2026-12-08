import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../lib/auth/AuthContext';
import { SyncProvider } from '../../lib/sync/SyncContext';
import { ReviewSessionPage } from './ReviewSessionPage';
import { resetDatabase } from '../../test/db';
import { createDeck } from '../../services/decks';
import { createVocabularyCard } from '../../services/cards';
import { db } from '../../lib/db/schema';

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

function renderReview() {
  render(
    <MemoryRouter initialEntries={['/review']}>
      <AuthProvider>
        <SyncProvider>
          <Routes>
            <Route path="/review" element={<ReviewSessionPage />} />
            <Route path="/" element={<p>Landing page</p>} />
          </Routes>
        </SyncProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

/**
 * One card only, so the session can't advance past it while a test is
 * inspecting its duplicate indicator, and reading-only so it contributes a
 * single review mode.
 */
async function seedCard(wordJa: string, reading: string) {
  const deck = await createDeck('T');
  return createVocabularyCard(deck.id, {
    wordJa,
    reading,
    definitionsEn: [],
    images: [],
    exampleSentences: [],
  });
}

/** As `seedOralOnlyCard`, but pinned to the typed-reading mode. */
async function seedReadingOnlyCard(
  wordJa: string,
  reading: string,
  extras: { definitionsEn?: string[]; exampleSentences?: string[] } = {},
) {
  const deck = await createDeck('T');
  const card = await createVocabularyCard(deck.id, {
    wordJa,
    reading,
    definitionsEn: extras.definitionsEn ?? [],
    images: [],
    exampleSentences: extras.exampleSentences ?? [],
  });
  const rows = await db.scheduling.where('cardId').equals(card.id).toArray();
  for (const row of rows) {
    if (row.modeId !== 'vocab_type_reading') await db.scheduling.delete(row.id);
  }
  return card;
}

/**
 * Pin the session to the one oral mode, so the prompt has no typing input
 * and the queue can't shuffle a different mode to the front. Content alone
 * can't produce a card with only `vocab_oral_en`, so drop the other modes'
 * scheduling rows — the due queue is built from those.
 */
async function seedOralOnlyCard(wordJa: string, definition: string) {
  const deck = await createDeck('T');
  const card = await createVocabularyCard(deck.id, {
    wordJa,
    definitionsEn: [definition],
    images: [],
    exampleSentences: [],
  });
  const rows = await db.scheduling.where('cardId').equals(card.id).toArray();
  for (const row of rows) {
    if (row.modeId !== 'vocab_oral_en') await db.scheduling.delete(row.id);
  }
  return card;
}

describe('the duplicate badge on the review screen', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    await resetDatabase();
  });

  describe('when the card has no duplicates', () => {
    it('shows no duplicate badge', async () => {
      await seedCard('猫', 'ねこ');

      renderReview();

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /答えを見る/ }),
        ).toBeEnabled();
      });
      expect(
        screen.queryByRole('button', { name: /重複の可能性/ }),
      ).not.toBeInTheDocument();
    });
  });

  describe('when the card has a duplicate', () => {
    it('flags it and lists it without leaving the session', async () => {
      const card = await seedCard('猫', 'ねこ');
      await db.cards.put({
        id: 'other-card',
        deckId: card.deckId,
        kind: 'vocabulary',
        content: {
          wordJa: '猫',
          reading: 'ねこ',
          definitionsEn: ['cat (a second card for the same word)'],
          images: [],
          exampleSentences: [],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
      });

      const user = userEvent.setup();
      renderReview();

      const badge = await screen.findByRole('button', {
        name: '重複の可能性があるカードが1枚あります',
      });
      await user.click(badge);

      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByRole('link', { name: '猫' }),
      ).toBeInTheDocument();
      // The same 同じ/違う switch as on the edit page.
      expect(
        within(dialog).getByRole('radio', { name: '同じ' }),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByRole('radio', { name: '違う' }),
      ).toBeInTheDocument();

      // The session is still underneath, uninterrupted.
      expect(
        screen.getByRole('button', { name: /答えを見る/ }),
      ).toBeInTheDocument();
    });

    it('opens the modal from the keyboard', async () => {
      const card = await seedOralOnlyCard('猫', 'cat');
      await db.cards.put({
        id: 'other-card',
        deckId: card.deckId,
        kind: 'vocabulary',
        content: {
          wordJa: '猫',
          reading: 'ねこ',
          definitionsEn: ['a cat, on a second card'],
          images: [],
          exampleSentences: [],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
      });

      const user = userEvent.setup();
      renderReview();

      const badge = await screen.findByRole('button', { name: /重複の可能性/ });
      badge.focus();
      await user.keyboard('{Enter}');

      // The badge activated rather than the window-level Enter handler
      // swallowing it and revealing the answer instead.
      expect(await screen.findByRole('dialog')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /^正解$/ }),
      ).not.toBeInTheDocument();
    });

    it('keeps Enter on a modal button from revealing the answer', async () => {
      const card = await seedCard('猫', 'ねこ');
      await db.cards.put({
        id: 'other-card',
        deckId: card.deckId,
        kind: 'vocabulary',
        content: {
          wordJa: '猫',
          reading: 'ねこ',
          definitionsEn: ['a cat, on a second card'],
          images: [],
          exampleSentences: [],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
      });

      const user = userEvent.setup();
      renderReview();

      await user.click(
        await screen.findByRole('button', { name: /重複の可能性/ }),
      );
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('radio', { name: '違う' }));
      within(dialog).getByRole('button', { name: '保存' }).focus();
      await user.keyboard('{Enter}');

      // The button activated, and the session behind the modal stayed on the
      // prompt rather than revealing the answer with nothing typed.
      await waitFor(async () => {
        expect((await db.cards.get(card.id))?.notDuplicateOf).toEqual([
          'other-card',
        ]);
      });
      expect(
        screen.queryByRole('button', { name: /^正解$/ }),
      ).not.toBeInTheDocument();
    });

    it('stops flagging the pair once it is marked 違う', async () => {
      const card = await seedCard('猫', 'ねこ');
      await db.cards.put({
        id: 'other-card',
        deckId: card.deckId,
        kind: 'vocabulary',
        content: {
          wordJa: '猫',
          reading: 'ねこ',
          definitionsEn: ['a cat, on a second card'],
          images: [],
          exampleSentences: [],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
      });

      const user = userEvent.setup();
      renderReview();

      const badge = await screen.findByRole('button', { name: /重複の可能性/ });
      await user.click(badge);
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('radio', { name: '違う' }));
      await user.click(within(dialog).getByRole('button', { name: '保存' }));

      // The verdict is recorded on both cards so the other one stops flagging
      // this pair too.
      await waitFor(() => {
        expect(badge).not.toBeInTheDocument();
      });
      expect((await db.cards.get(card.id))?.notDuplicateOf).toEqual([
        'other-card',
      ]);
      expect((await db.cards.get('other-card'))?.notDuplicateOf).toEqual([
        card.id,
      ]);
    });

    it('merges a card marked 同じ into the one under review', async () => {
      const card = await seedCard('猫', 'ねこ');
      await db.cards.put({
        id: 'other-card',
        deckId: card.deckId,
        kind: 'vocabulary',
        content: {
          wordJa: '猫',
          reading: 'ねこ',
          definitionsEn: ['a cat, on a second card'],
          images: [],
          exampleSentences: [],
        },
        updatedAt: Temporal.Now.instant().epochMilliseconds,
      });

      const user = userEvent.setup();
      renderReview();

      const badge = await screen.findByRole('button', { name: /重複の可能性/ });
      await user.click(badge);
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('radio', { name: '同じ' }));
      await user.click(within(dialog).getByRole('button', { name: '保存' }));

      await waitFor(async () => {
        expect(await db.cards.get('other-card')).toBeUndefined();
      });
      const merged = await db.cards.get(card.id);
      expect(
        merged?.kind === 'vocabulary' && merged.content.definitionsEn,
      ).toEqual(['a cat, on a second card']);
      // Nothing left to flag, and the session carries on with the same card.
      await waitFor(() => {
        expect(dialog).not.toBeInTheDocument();
      });
      expect(badge).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /答えを見る/ }),
      ).toBeInTheDocument();
    });
  });
});

describe('pressing Enter in an oral mode', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    await resetDatabase();
  });

  it('reveals the answer with nothing focused', async () => {
    await seedOralOnlyCard('猫', 'cat');

    const user = userEvent.setup();
    renderReview();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /答えを見る/ })).toBeEnabled();
    });
    // The window-level handler is what covers Enter with no control focused.
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard('{Enter}');

    expect(
      await screen.findByRole('button', { name: /^正解$/ }),
    ).toBeInTheDocument();
  });

  it('reveals the answer with the reveal button focused', async () => {
    await seedOralOnlyCard('猫', 'cat');

    const user = userEvent.setup();
    renderReview();

    const reveal = await screen.findByRole('button', { name: /答えを見る/ });
    await waitFor(() => expect(reveal).toBeEnabled());
    reveal.focus();
    await user.keyboard('{Enter}');

    expect(
      await screen.findByRole('button', { name: /^正解$/ }),
    ).toBeInTheDocument();
  });
});

describe('the duplicate modal on the review screen', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    await resetDatabase();
  });

  async function addDuplicateOf(card: { deckId: string }) {
    await db.cards.put({
      id: 'other-card',
      deckId: card.deckId,
      kind: 'vocabulary',
      content: {
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: ['a cat, on a second card'],
        images: [],
        exampleSentences: [],
      },
      updatedAt: Temporal.Now.instant().epochMilliseconds,
    });
  }

  describe('after closing it', () => {
    it('returns focus to the typing input', async () => {
      const card = await seedReadingOnlyCard('猫', 'ねこ');
      await addDuplicateOf(card);

      const user = userEvent.setup();
      renderReview();

      await user.click(
        await screen.findByRole('button', { name: /重複の可能性/ }),
      );
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: '閉じる' }));

      // Not the badge the focus trap would otherwise restore to, where typing
      // would go nowhere and Enter would just re-open the modal.
      const input = screen.getByRole('textbox');
      await waitFor(() => expect(input).toHaveFocus());
      await user.keyboard('ねこ{Enter}');
      expect(
        await screen.findByRole('button', { name: /^正解$/ }),
      ).toBeInTheDocument();
    });

    it('returns focus to the reveal button in an oral mode', async () => {
      const card = await seedOralOnlyCard('猫', 'cat');
      await addDuplicateOf(card);

      const user = userEvent.setup();
      renderReview();

      await user.click(
        await screen.findByRole('button', { name: /重複の可能性/ }),
      );
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: '閉じる' }));

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /答えを見る/ }),
        ).toHaveFocus();
      });
      await user.keyboard('{Enter}');
      expect(
        await screen.findByRole('button', { name: /^正解$/ }),
      ).toBeInTheDocument();
    });

    it('returns focus to the grading controls once the answer is revealed', async () => {
      const card = await seedOralOnlyCard('猫', 'cat');
      await addDuplicateOf(card);

      const user = userEvent.setup();
      renderReview();

      await user.click(
        await screen.findByRole('button', { name: /答えを見る/ }),
      );
      const correct = await screen.findByRole('button', { name: /^正解$/ });

      await user.click(screen.getByRole('button', { name: /重複の可能性/ }));
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: '閉じる',
        }),
      );

      // Not left on the badge, where Enter would just re-open the modal.
      await waitFor(() => expect(correct).toHaveFocus());
    });

    it('returns focus to the grading controls when marking 違う removed the badge', async () => {
      const card = await seedOralOnlyCard('猫', 'cat');
      await addDuplicateOf(card);

      const user = userEvent.setup();
      renderReview();

      await user.click(
        await screen.findByRole('button', { name: /答えを見る/ }),
      );
      const correct = await screen.findByRole('button', { name: /^正解$/ });

      const badge = screen.getByRole('button', { name: /重複の可能性/ });
      await user.click(badge);
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('radio', { name: '違う' }));
      await user.click(within(dialog).getByRole('button', { name: '保存' }));

      // The badge is gone, so the focus trap has nothing to restore to.
      await waitFor(() => {
        expect(badge).not.toBeInTheDocument();
      });
      await waitFor(() => expect(correct).toHaveFocus());
    });

    it('leaves an opened hint disclosure open', async () => {
      const card = await seedReadingOnlyCard('猫', 'ねこ', {
        definitionsEn: ['cat'],
        exampleSentences: ['猫がいます'],
      });
      await addDuplicateOf(card);

      const user = userEvent.setup();
      renderReview();

      const toggle = await screen.findByRole('button', { name: /表示$/ });
      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');

      await user.click(screen.getByRole('button', { name: /重複の可能性/ }));
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: '閉じる',
        }),
      );

      // Restoring focus must not restart the prompt — the hints the user just
      // opened stay open.
      await waitFor(() => expect(screen.getByRole('textbox')).toHaveFocus());
      expect(screen.getByRole('button', { name: /表示$/ })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
    });
  });

  describe('while it is open', () => {
    it('leaves the time out of the answer latency', async () => {
      const card = await seedOralOnlyCard('猫', 'cat');
      await addDuplicateOf(card);

      const user = userEvent.setup();
      renderReview();

      await user.click(
        await screen.findByRole('button', { name: /重複の可能性/ }),
      );
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: '閉じる',
        }),
      );
      await user.click(
        await screen.findByRole('button', { name: /答えを見る/ }),
      );
      await user.click(await screen.findByRole('button', { name: /^正解$/ }));

      // Timing is discarded rather than counting the detour as thinking time,
      // which would drag the FSRS grade down.
      await waitFor(async () => {
        const events = await db.reviewEvents
          .where('cardId')
          .equals(card.id)
          .toArray();
        expect(events).toHaveLength(1);
        expect(events[0].responseMs).toBeNull();
      });
    });
  });

  describe('after a failed save', () => {
    it('reopens without the old error', async () => {
      const card = await seedOralOnlyCard('猫', 'cat');
      await addDuplicateOf(card);

      const user = userEvent.setup();
      renderReview();

      await user.click(
        await screen.findByRole('button', { name: /重複の可能性/ }),
      );
      const dialog = await screen.findByRole('dialog');

      // Make the dismissal write fail once, so the modal shows an error.
      const put = vi
        .spyOn(db.cards, 'bulkPut')
        .mockRejectedValueOnce(new Error('書き込み失敗'));
      await user.click(within(dialog).getByRole('radio', { name: '違う' }));
      await user.click(within(dialog).getByRole('button', { name: '保存' }));
      expect(
        await within(dialog).findByText('書き込み失敗'),
      ).toBeInTheDocument();
      put.mockRestore();

      await user.click(within(dialog).getByRole('button', { name: '閉じる' }));
      await user.click(screen.getByRole('button', { name: /重複の可能性/ }));

      expect(
        within(await screen.findByRole('dialog')).queryByText('書き込み失敗'),
      ).not.toBeInTheDocument();
    });
  });
});
