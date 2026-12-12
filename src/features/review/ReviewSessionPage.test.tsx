import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../lib/auth/AuthContext';
import { CardSyncProvider } from '../cardSync/CardSyncContext';
import { ReviewSessionPage } from './ReviewSessionPage';
import { resetDatabase } from '../../test/db';
import {
  createGrammarCard,
  createVocabularyCard,
  loadSchedulingRow,
  updateSchedulingRow,
} from '../../services/cards';
import { deserializeFsrs, serializeFsrs } from '../../lib/srs/schedule';
import { db } from '../../lib/db/schema';
import type { ReviewModeId } from '../../domain/types';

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

/**
 * The header count paragraph, matched on its full text. Its numbers sit in
 * their own coloured <span>s, so testing-library's default text matching —
 * which only sees an element's direct text nodes — can't match the whole
 * line on its own.
 */
function headerCount(text: string) {
  return screen.getByText(
    (_, el) => el?.tagName === 'P' && el.textContent === text,
  );
}

/** Puts every other mode of the card off until next month, so the review
 * opens on this one. */
async function keepOnlyModeDue(cardId: string, modeId: ReviewModeId) {
  const nextMonth = Temporal.Now.instant().add({
    hours: 24 * 30,
  }).epochMilliseconds;
  await db.scheduling
    .filter((row) => row.cardId === cardId && row.modeId !== modeId)
    .modify({ due: nextMonth });
}

describe('ReviewSessionPage', () => {
  // Every test here reviews from the same "/review" (unscoped) route, which
  // shares one review-session-timer scope ("all") backed by sessionStorage —
  // clear it so a session left running by one test can't leak its elapsed
  // time/reviewed count into the next.
  beforeEach(() => {
    sessionStorage.clear();
  });

  describe('when nothing is due', () => {
    it('redirects to the landing page', async () => {
      await resetDatabase();

      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
                <Route path="/cards" element={<p>Landing page</p>} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      expect(await screen.findByText('Landing page')).toBeInTheDocument();
    });
  });

  describe('grading', () => {
    it('shows a due card and moves on once it is graded', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      await createVocabularyCard({
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: ['cat'],
        images: [],
        exampleSentences: [],
      });

      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /答えを見る/ }),
        ).toBeEnabled();
      });

      await user.click(screen.getByRole('button', { name: /答えを見る/ }));
      expect(
        await screen.findByRole('button', { name: /^正解$/ }),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /^正解$/ }));

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /答えを見る/ }),
        ).toBeInTheDocument();
      });
      expect(headerCount('残り2枚')).toBeInTheDocument();
    });

    it('grades a double-clicked answer only once', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      await createVocabularyCard({
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: ['cat'],
        images: [],
        exampleSentences: [],
      });

      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /答えを見る/ }),
        ).toBeEnabled();
      });
      await user.click(screen.getByRole('button', { name: /答えを見る/ }));
      const correct = await screen.findByRole('button', { name: /^正解$/ });
      fireEvent.click(correct);
      fireEvent.click(correct);

      await waitFor(() => {
        expect(headerCount('残り2枚')).toBeInTheDocument();
      });
      expect(await db.reviewEvents.count()).toBe(1);
    });

    it('splits the header count into remaining and needs-correction', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      await createVocabularyCard({
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: ['cat'],
        images: [],
        exampleSentences: [],
      });

      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /答えを見る/ }),
        ).toBeEnabled();
      });
      expect(headerCount('残り3枚')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /答えを見る/ }));
      await user.click(await screen.findByRole('button', { name: /^不正解$/ }));

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /答えを見る/ }),
        ).toBeInTheDocument();
      });
      // Still 3 cards left in the queue overall, but one of them now needs a
      // correcting retry rather than being reviewed for the first time.
      const count = headerCount('残り2枚・やり直し1枚');
      expect(count).toBeInTheDocument();
      // Only the two numbers are accented (blue for remaining, pink for
      // needs-correction); the labels around them stay in the muted text.
      expect(count.querySelector('.review-count-remaining')).toHaveTextContent(
        '2',
      );
      expect(count.querySelector('.review-count-wrong')).toHaveTextContent('1');
    });

    describe('after an incorrect answer', () => {
      it('takes the grading buttons away while the next card loads', async () => {
        await resetDatabase();
        const user = userEvent.setup();
        await createVocabularyCard({
          wordJa: '猫',
          reading: 'ねこ',
          definitionsEn: ['cat'],
          images: [],
          exampleSentences: [],
        });
        await createVocabularyCard({
          wordJa: '犬',
          reading: 'いぬ',
          definitionsEn: ['dog'],
          images: [],
          exampleSentences: [],
        });

        render(
          <MemoryRouter initialEntries={['/review']}>
            <AuthProvider>
              <CardSyncProvider>
                <Routes>
                  <Route path="/review" element={<ReviewSessionPage />} />
                </Routes>
              </CardSyncProvider>
            </AuthProvider>
          </MemoryRouter>,
        );

        await waitFor(() => {
          expect(
            screen.getByRole('button', { name: /答えを見る/ }),
          ).toBeEnabled();
        });

        await user.click(screen.getByRole('button', { name: /答えを見る/ }));
        const incorrect = screen.getByRole('button', { name: /^不正解$/ });
        await user.click(incorrect);

        await waitFor(() => {
          expect(screen.getByText('次。。。')).toBeInTheDocument();
        });
        expect(incorrect).not.toBeInTheDocument();
      });
    });
  });

  describe('after a page refresh', () => {
    it('keeps the session timer and reviewed count across a page refresh', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      for (const [wordJa, reading] of [
        ['猫', 'ねこ'],
        ['犬', 'いぬ'],
      ]) {
        await createVocabularyCard({
          wordJa,
          reading,
          definitionsEn: [],
          images: [],
          exampleSentences: [],
        });
      }

      const renderPage = () =>
        render(
          <MemoryRouter initialEntries={['/review']}>
            <AuthProvider>
              <CardSyncProvider>
                <Routes>
                  <Route path="/review" element={<ReviewSessionPage />} />
                </Routes>
              </CardSyncProvider>
            </AuthProvider>
          </MemoryRouter>,
        );

      const first = renderPage();
      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /答えを見る/ }),
        ).toBeEnabled();
      });
      await user.click(screen.getByRole('button', { name: /答えを見る/ }));
      await user.click(await screen.findByRole('button', { name: /^正解$/ }));
      await waitFor(() => {
        expect(headerCount('残り1枚')).toBeInTheDocument();
      });

      // Simulate a page refresh: tear down and mount a fresh instance — the
      // timer/count must be picked back up from sessionStorage, not reset.
      first.unmount();
      renderPage();

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /答えを見る/ }),
        ).toBeEnabled();
      });
      await user.click(screen.getByRole('button', { name: /答えを見る/ }));
      await user.click(await screen.findByRole('button', { name: /^正解$/ }));

      expect(
        await screen.findByText('全カードやり終わった!'),
      ).toBeInTheDocument();
      expect(screen.getByText(/分で2枚を復習しました/)).toBeInTheDocument();
    });
  });

  describe('editing the card', () => {
    function renderReview() {
      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );
    }

    async function seedReadingCard() {
      await resetDatabase();
      const card = await createVocabularyCard({
        wordJa: '保険',
        reading: 'ほけん',
        definitionsEn: ['insurance'],
        images: [],
        exampleSentences: [],
      });
      await keepOnlyModeDue(card.id, 'vocab_type_reading');
      return card;
    }

    it('opens the editor over the review for the card on screen', async () => {
      await seedReadingCard();
      const user = userEvent.setup();
      renderReview();

      await user.type(await screen.findByLabelText(/ひらがなで/), 'ほけ');
      await user.click(screen.getByRole('button', { name: 'カード編集' }));

      const editor = await screen.findByRole('dialog', { name: 'カード編集' });
      expect(within(editor).getByDisplayValue('保険')).toBeInTheDocument();
    });

    describe('after closing the editor', () => {
      it('keeps the typed answer', async () => {
        await seedReadingCard();
        const user = userEvent.setup();
        renderReview();

        await user.type(await screen.findByLabelText(/ひらがなで/), 'ほけ');
        await user.click(screen.getByRole('button', { name: 'カード編集' }));
        const editor = await screen.findByRole('dialog', {
          name: 'カード編集',
        });
        await user.click(
          within(editor).getByRole('button', { name: '閉じる' }),
        );

        expect(editor).not.toBeInTheDocument();
        expect(screen.getByLabelText(/ひらがなで/)).toHaveValue('ほけ');
      });

      it('puts focus back in the answer input', async () => {
        await seedReadingCard();
        const user = userEvent.setup();
        renderReview();

        const input = await screen.findByLabelText(/ひらがなで/);
        await user.type(input, 'ほけ');
        await user.click(screen.getByRole('button', { name: 'カード編集' }));
        const editor = await screen.findByRole('dialog', {
          name: 'カード編集',
        });
        await user.click(
          within(editor).getByRole('button', { name: '閉じる' }),
        );

        await waitFor(() => expect(input).toHaveFocus());
      });

      it('puts focus back on the grading button it was on', async () => {
        await seedReadingCard();
        const user = userEvent.setup();
        renderReview();

        await user.type(
          await screen.findByLabelText(/ひらがなで/),
          'ほけん{Enter}',
        );
        const correct = await screen.findByRole('button', { name: /^正解$/ });
        await waitFor(() => expect(correct).toHaveFocus());
        await user.click(screen.getByRole('button', { name: 'カード編集' }));
        const editor = await screen.findByRole('dialog', {
          name: 'カード編集',
        });
        await user.click(
          within(editor).getByRole('button', { name: '閉じる' }),
        );

        await waitFor(() => expect(correct).toHaveFocus());
      });

      it('keeps the needs-correction count', async () => {
        await resetDatabase();
        for (const [word, reading] of [
          ['猫', 'ねこ'],
          ['犬', 'いぬ'],
          ['鳥', 'とり'],
        ] as const) {
          await createVocabularyCard({
            wordJa: word,
            reading,
            definitionsEn: [],
            images: [],
            exampleSentences: [],
          });
        }
        const user = userEvent.setup();
        renderReview();

        await user.click(
          await screen.findByRole('button', { name: /答えを見る/ }),
        );
        await user.click(
          await screen.findByRole('button', { name: /^不正解$/ }),
        );
        await screen.findByRole('button', { name: /答えを見る/ });
        expect(headerCount('残り2枚・やり直し1枚')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'カード編集' }));
        const editor = await screen.findByRole('dialog', {
          name: 'カード編集',
        });
        await user.click(
          within(editor).getByRole('button', { name: '閉じる' }),
        );

        expect(headerCount('残り2枚・やり直し1枚')).toBeInTheDocument();
      });
    });

    describe('after deleting the card', () => {
      it('starts the next card afresh', async () => {
        await resetDatabase();
        await createVocabularyCard({
          wordJa: '保険',
          reading: 'ほけん',
          definitionsEn: [],
          images: [],
          exampleSentences: [],
        });
        await createVocabularyCard({
          wordJa: '運営',
          reading: 'うんえい',
          definitionsEn: [],
          images: [],
          exampleSentences: [],
        });
        const user = userEvent.setup();
        renderReview();

        const input = await screen.findByLabelText(/ひらがなで/);
        const shownWord = screen.getByText(/保険|運営/).textContent;
        await user.type(input, 'ほ');
        await user.click(screen.getByRole('button', { name: 'カード編集' }));
        const editor = await screen.findByRole('dialog', {
          name: 'カード編集',
        });
        await user.click(within(editor).getByRole('button', { name: '削除' }));
        await user.click(
          within(await screen.findByRole('dialog', { name: '' })).getByRole(
            'button',
            { name: '削除' },
          ),
        );

        await waitFor(() => expect(editor).not.toBeInTheDocument());
        const remainingWord = shownWord === '保険' ? '運営' : '保険';
        expect(await screen.findByText(remainingWord)).toBeInTheDocument();
        expect(screen.getByLabelText(/ひらがなで/)).toHaveValue('');
      });
    });

    describe('after saving an edit', () => {
      it('shows the edited card', async () => {
        await seedReadingCard();
        const user = userEvent.setup();
        renderReview();

        await user.type(
          await screen.findByLabelText(/ひらがなで/),
          'ほ{Enter}',
        );
        await screen.findByRole('button', { name: /^正解$/ });
        await user.click(screen.getByRole('button', { name: 'カード編集' }));
        const editor = await screen.findByRole('dialog', {
          name: 'カード編集',
        });
        const reading = within(editor).getByDisplayValue('ほけん');
        await user.clear(reading);
        await user.type(reading, 'ほ');
        await user.click(within(editor).getByRole('button', { name: '保存' }));

        await waitFor(() => expect(editor).not.toBeInTheDocument());
        expect(
          await screen.findByRole('group', { name: '答え' }),
        ).toBeInTheDocument();
      });
    });
  });

  describe('flipping the card', () => {
    async function renderReadingReview() {
      await resetDatabase();
      const card = await createVocabularyCard({
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: ['cat'],
        images: [],
        exampleSentences: [],
      });
      await keepOnlyModeDue(card.id, 'vocab_type_reading');
      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );
      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /答えを見る/ }),
        ).toBeEnabled();
      });
    }

    function isHiddenFromScreenReaders(element: Element) {
      return element.closest('[aria-hidden="true"]') !== null;
    }

    describe('on a wide screen', () => {
      it('keeps the question available once the answer is revealed', async () => {
        const user = userEvent.setup();
        await renderReadingReview();

        await user.type(screen.getByRole('textbox'), 'ねこ{Enter}');

        await screen.findByRole('button', { name: '正解' });
        expect(isHiddenFromScreenReaders(screen.getByText('猫'))).toBe(false);
      });
    });

    describe('on a phone', () => {
      beforeEach(() => {
        vi.stubGlobal(
          'matchMedia',
          (query: string) =>
            ({
              matches: query === '(max-width: 759.98px)',
              addEventListener: () => {},
              removeEventListener: () => {},
            }) as unknown as MediaQueryList,
        );
        return () => vi.unstubAllGlobals();
      });

      it('turns the question face away once the answer is revealed', async () => {
        const user = userEvent.setup();
        await renderReadingReview();

        await user.type(screen.getByRole('textbox'), 'いぬ{Enter}');

        await screen.findByRole('button', { name: '不正解' });
        expect(isHiddenFromScreenReaders(screen.getByText('猫'))).toBe(true);
      });
    });
  });

  describe('revealing the answer', () => {
    it('keeps the question and shows the correct reading', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      await createVocabularyCard({
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: [''],
        images: [],
        exampleSentences: [],
      });

      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /答えを見る/ }),
        ).toBeEnabled();
      });

      expect(screen.getByText('猫')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /答えを見る/ }));

      expect(
        await screen.findByRole('button', { name: /^正解$/ }),
      ).toBeInTheDocument();
      expect(screen.getByText('猫')).toBeInTheDocument();
      expect(
        document.querySelector('[data-reading-diff-line="correct"]'),
      ).toHaveTextContent('ねこ');
    });

    describe('and taking it back', () => {
      it('leaves the schedule as it was', async () => {
        await resetDatabase();
        const user = userEvent.setup();
        const card = await createVocabularyCard({
          wordJa: '猫',
          reading: 'ねこ',
          definitionsEn: ['cat'],
          images: [],
          exampleSentences: [],
        });
        await keepOnlyModeDue(card.id, 'vocab_type_reading');
        const schedulesBefore = await db.scheduling.toArray();
        await db.queuedChanges.clear();
        render(
          <MemoryRouter initialEntries={['/review']}>
            <AuthProvider>
              <CardSyncProvider>
                <Routes>
                  <Route path="/review" element={<ReviewSessionPage />} />
                </Routes>
              </CardSyncProvider>
            </AuthProvider>
          </MemoryRouter>,
        );

        await user.type(
          await screen.findByLabelText(/ひらがなで/),
          'ねこ{Enter}',
        );
        await user.click(
          await screen.findByRole('button', { name: 'やり直す' }),
        );

        expect(screen.getByLabelText(/ひらがなで/)).toHaveValue('ねこ');
        expect(await db.scheduling.toArray()).toEqual(schedulesBefore);
        expect(await db.queuedChanges.count()).toBe(0);
      });
    });

    it('shows the typed reading aligned under the correct one', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      await createVocabularyCard({
        wordJa: '瞬間',
        reading: 'しゅんかん',
        definitionsEn: [''],
        images: [],
        exampleSentences: [],
      });

      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      const input = await screen.findByLabelText(/ひらがなで/);
      await user.type(input, 'しゅかん{Enter}');

      const comparison = await screen.findByRole('group', {
        name: /答えの比較/,
      });
      const correctLine = comparison.querySelector(
        '[data-reading-diff-line="correct"]',
      );
      const typedLine = comparison.querySelector(
        '[data-reading-diff-line="yours"]',
      );

      expect(screen.getByText('瞬間')).toBeInTheDocument();
      expect(correctLine).toHaveTextContent('しゅんかん');
      expect(typedLine).toHaveTextContent('しゅ-かん');
      expect(screen.getByRole('button', { name: /^不正解$/ })).toHaveFocus();
    });
  });

  describe('undoing the last judgement', () => {
    it('reopens the answer with the question still showing', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      await createVocabularyCard({
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: [''],
        images: [],
        exampleSentences: [],
      });

      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /答えを見る/ }),
        ).toBeEnabled();
      });

      await user.click(screen.getByRole('button', { name: /答えを見る/ }));
      await user.click(screen.getByRole('button', { name: /^正解$/ }));

      // Grading is async (it writes the undo record before the queue empties).
      // Wait for the queue to empty so the undo record is committed before we
      // undo — otherwise undo can race the grade and find no record.
      await screen.findByText('全カードやり終わった!');

      await user.click(screen.getByRole('button', { name: '取り消す' }));

      expect(
        await screen.findByRole('button', { name: /^正解$/ }),
      ).toBeInTheDocument();
      expect(screen.getByText('猫')).toBeInTheDocument();
      expect(
        document.querySelector('[data-reading-diff-line="correct"]'),
      ).toHaveTextContent('ねこ');
    });

    it('restores the entered answer', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      await createVocabularyCard({
        wordJa: '保険',
        reading: 'ほけん',
        definitionsEn: [''],
        images: [],
        exampleSentences: [],
      });

      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /答えを見る/ }),
        ).toBeEnabled();
      });

      // Enter a wrong reading (missing ん), reveal, and mark it incorrect.
      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: 'ほけ' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      await user.click(await screen.findByRole('button', { name: /^不正解$/ }));

      // Wait for the grade to land (the prompt returns) so the undo record is
      // committed before we undo — otherwise undo can race the grade.
      await screen.findByRole('button', { name: /答えを見る/ });

      await user.click(screen.getByRole('button', { name: '取り消す' }));

      // The answer screen reopens showing what was entered, not a blank answer.
      // The answer panel stays permanently mounted (just hidden) behind the
      // prompt, so `findByText` can resolve before the undo's async state
      // updates land — assert on the actual diff content via `waitFor` rather
      // than a synchronous check right after.
      expect(await screen.findByText('あなたの答え')).toBeInTheDocument();
      await waitFor(() => {
        expect(
          document.querySelector('[data-reading-diff-line="yours"]')
            ?.textContent,
        ).toContain('ほけ');
      });
    });
  });

  async function renderReviewOf(cardId: string, modeId: ReviewModeId) {
    await keepOnlyModeDue(cardId, modeId);
    render(
      <MemoryRouter initialEntries={['/review']}>
        <AuthProvider>
          <CardSyncProvider>
            <Routes>
              <Route path="/review" element={<ReviewSessionPage />} />
            </Routes>
          </CardSyncProvider>
        </AuthProvider>
      </MemoryRouter>,
    );
  }

  describe('submitting an answer that cannot be graded', () => {
    it('blocks a reading answer that contains kanji', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      await createVocabularyCard({
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: [''],
        images: [],
        exampleSentences: [],
      });

      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      const input = await screen.findByLabelText(/ひらがなで/);
      await user.type(input, '猫{Enter}');

      expect(await screen.findByText(/ひらがなのみを使用/)).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /^正解$/ }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /答えを見る/ }),
      ).toBeInTheDocument();
    });

    it('blocks a kana-only answer to a type-the-word question whose answer has kanji', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      const card = await createVocabularyCard({
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: ['cat'],
        images: [],
        exampleSentences: [],
      });

      await keepOnlyModeDue(card.id, 'vocab_type_word_from_clue');
      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      const input = await screen.findByLabelText('日本語で');
      await user.type(input, 'ねこ{Enter}');

      expect(await screen.findByText(/漢字が必要/)).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /^正解$/ }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /答えを見る/ }),
      ).toBeInTheDocument();
    });

    it('blocks a word flagged as confusable', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      const card = await createVocabularyCard({
        wordJa: '細い',
        reading: 'ほそい',
        definitionsEn: ['thin'],
        images: [],
        exampleSentences: [],
        confusedWith: ['痩せる'],
      });

      await keepOnlyModeDue(card.id, 'vocab_type_word_from_clue');
      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      const input = await screen.findByLabelText('日本語で');
      await user.type(input, '痩せる{Enter}');

      expect(
        await screen.findByText(/このカードの解答と似ています/),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /^正解$/ }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /答えを見る/ }),
      ).toBeInTheDocument();
    });

    it('blocks a kana-only answer to a gap whose answer has kanji', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      const card = await createGrammarCard({
        sentenceWithGap: 'その___に至った',
        gapMarker: '___',
        construction: '結論',
        translationEn: 'reached that conclusion',
        readings: {},
        images: [],
      });

      await keepOnlyModeDue(card.id, 'grammar_type_construction');
      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      const input = await screen.findByLabelText('空欄1');
      await user.type(input, 'けつろん{Enter}');

      expect(await screen.findByText(/漢字が必要/)).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /^正解$/ }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /答えを見る/ }),
      ).toBeInTheDocument();
    });

    it('blocks an English answer to a type-the-word question', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      const card = await createVocabularyCard({
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: ['cat'],
        images: [],
        exampleSentences: [],
      });

      await keepOnlyModeDue(card.id, 'vocab_type_word_from_clue');
      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      const input = await screen.findByLabelText('日本語で');
      await user.type(input, 'cat{Enter}');

      expect(
        await screen.findByText(/解答は日本語で入力してください/),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /^正解$/ }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /答えを見る/ }),
      ).toBeInTheDocument();
    });

    it('clears the warning once the answer is corrected, including after undoing the reveal', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      await createVocabularyCard({
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: [''],
        images: [],
        exampleSentences: [],
      });

      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      const input = await screen.findByLabelText(/ひらがなで/);
      await user.type(input, '猫{Enter}');
      const warning = await screen.findByText(/ひらがなのみを使用/);

      await user.clear(input);
      await user.type(input, 'ねこ{Enter}');

      const correctButton = await screen.findByRole('button', {
        name: /^正解$/,
      });
      expect(warning).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /やり直す/ }));

      // The typing input stays mounted (and findable) while the answer shows,
      // and only gets focus back a render after the card flips back, so wait
      // for the focus itself rather than for the input to be found.
      const reopenedInput = screen.getByLabelText(/ひらがなで/);
      await waitFor(() => expect(reopenedInput).toHaveFocus());
      expect(reopenedInput).toHaveValue('ねこ');
      expect(screen.queryByText(/ひらがなのみを使用/)).not.toBeInTheDocument();
      // The answer panel stays mounted (so revealing never resizes the card)
      // but must go back to being non-interactive once the reveal is undone.
      expect(correctButton.closest('[aria-hidden="true"]')).not.toBeNull();
      expect(correctButton.closest('[inert]')).not.toBeNull();
    });
  });

  describe('accepting answers that look wrong but are right', () => {
    it("grades a kana answer listed in the card's other accepted answers as correct", async () => {
      await resetDatabase();
      const user = userEvent.setup();
      const card = await createVocabularyCard({
        wordJa: '猫',
        reading: 'ねこ',
        definitionsEn: ['cat'],
        images: [],
        exampleSentences: [],
        alternateAnswers: ['ねこ'],
      });
      await renderReviewOf(card.id, 'vocab_type_word_from_clue');

      const input = await screen.findByLabelText('日本語で');
      await user.type(input, 'ねこ{Enter}');

      expect(await screen.findByText('正解です')).toBeInTheDocument();
    });

    it('grades a correct answer that contains Latin script, e.g. a loanword', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      const card = await createVocabularyCard({
        wordJa: 'Tシャツ',
        reading: '',
        definitionsEn: ['T-shirt'],
        images: [],
        exampleSentences: [],
      });

      await keepOnlyModeDue(card.id, 'vocab_type_word_from_clue');
      render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <CardSyncProvider>
              <Routes>
                <Route path="/review" element={<ReviewSessionPage />} />
              </Routes>
            </CardSyncProvider>
          </AuthProvider>
        </MemoryRouter>,
      );

      const input = await screen.findByLabelText('日本語で');
      await user.type(input, 'Tシャツ{Enter}');

      expect(
        await screen.findByRole('button', { name: /^正解$/ }),
      ).toBeInTheDocument();
    });
  });
});

describe('ReviewSessionPage when a card becomes a leech', () => {
  /** A single-mode (vocab_type_reading) card whose scheduling row is
   *  pre-seeded just below the leech threshold, so one more incorrect
   *  answer in the test crosses it. */
  async function seedCardNearLeechThreshold() {
    const card = await createVocabularyCard({
      wordJa: '保険',
      reading: 'ほけん',
      definitionsEn: [],
      images: [],
      exampleSentences: [],
    });
    const row = await loadSchedulingRow(card.id, 'vocab_type_reading');
    if (!row) throw new Error('expected a scheduling row for the seeded card');
    const fsrsCard = deserializeFsrs(row.fsrs);
    fsrsCard.state = 2; // Review — lapses only accrue from this state
    fsrsCard.lapses = 3;
    fsrsCard.stability = 5;
    fsrsCard.difficulty = 5;
    await updateSchedulingRow({
      ...row,
      fsrs: serializeFsrs(fsrsCard),
      due: Temporal.Now.instant().epochMilliseconds,
    });
    return card;
  }

  function renderLeechReview() {
    render(
      <MemoryRouter initialEntries={['/review']}>
        <AuthProvider>
          <CardSyncProvider>
            <Routes>
              <Route path="/review" element={<ReviewSessionPage />} />
            </Routes>
          </CardSyncProvider>
        </AuthProvider>
      </MemoryRouter>,
    );
  }

  async function answerIncorrectlyAndOpenLeechModal(
    user: ReturnType<typeof userEvent.setup>,
  ) {
    const input = await screen.findByLabelText(/ひらがなで/);
    await user.type(input, 'ちがう{Enter}');
    await user.click(await screen.findByRole('button', { name: /^不正解$/ }));
    return await screen.findByText('リーチと判定されました');
  }

  it('marks the row a leech and keeps reviewing it when 除外 is picked', async () => {
    await resetDatabase();
    const user = userEvent.setup();
    await seedCardNearLeechThreshold();

    render(
      <MemoryRouter initialEntries={['/review']}>
        <AuthProvider>
          <CardSyncProvider>
            <Routes>
              <Route path="/review" element={<ReviewSessionPage />} />
            </Routes>
          </CardSyncProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    const leechMessage = await answerIncorrectlyAndOpenLeechModal(user);
    await user.click(screen.getByRole('button', { name: '除外' }));

    expect(leechMessage).not.toBeInTheDocument();
    expect(await screen.findByText('リーチ')).toBeInTheDocument();
  });

  it('deletes the card when 削除 is picked', async () => {
    await resetDatabase();
    const user = userEvent.setup();
    const card = await seedCardNearLeechThreshold();

    render(
      <MemoryRouter initialEntries={['/review']}>
        <AuthProvider>
          <CardSyncProvider>
            <Routes>
              <Route path="/review" element={<ReviewSessionPage />} />
            </Routes>
          </CardSyncProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    const leechMessage = await answerIncorrectlyAndOpenLeechModal(user);
    await user.click(screen.getByRole('button', { name: '削除' }));

    expect(leechMessage).not.toBeInTheDocument();
    expect(
      await screen.findByText('全カードやり終わった!'),
    ).toBeInTheDocument();
    expect(await db.cards.get(card.id)).toBeUndefined();
  });

  describe('when 編集 is picked', () => {
    it('opens the card editor over the review', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      await seedCardNearLeechThreshold();
      renderLeechReview();

      await answerIncorrectlyAndOpenLeechModal(user);
      await user.click(screen.getByRole('button', { name: '編集' }));

      const editor = await screen.findByRole('dialog', { name: 'カード編集' });
      expect(within(editor).getByDisplayValue('保険')).toBeInTheDocument();
    });

    it('moves on once the edit is saved', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      await seedCardNearLeechThreshold();
      renderLeechReview();

      await answerIncorrectlyAndOpenLeechModal(user);
      await user.click(screen.getByRole('button', { name: '編集' }));
      const editor = await screen.findByRole('dialog', { name: 'カード編集' });
      await user.click(within(editor).getByRole('button', { name: '保存' }));

      await waitFor(() => expect(editor).not.toBeInTheDocument());
      expect(await screen.findByLabelText(/ひらがなで/)).toHaveValue('');
      expect(headerCount('残り0枚・やり直し1枚')).toBeInTheDocument();
    });

    it('goes back to the leech prompt when the editor is closed unsaved', async () => {
      await resetDatabase();
      const user = userEvent.setup();
      await seedCardNearLeechThreshold();
      renderLeechReview();

      await answerIncorrectlyAndOpenLeechModal(user);
      await user.click(screen.getByRole('button', { name: '編集' }));
      const editor = await screen.findByRole('dialog', { name: 'カード編集' });
      await user.click(within(editor).getByRole('button', { name: '閉じる' }));

      expect(
        await screen.findByText('リーチと判定されました'),
      ).toBeInTheDocument();
    });
  });

  it('clears the leech flag when its badge is clicked', async () => {
    await resetDatabase();
    const user = userEvent.setup();
    const card = await seedCardNearLeechThreshold();

    render(
      <MemoryRouter initialEntries={['/review']}>
        <AuthProvider>
          <CardSyncProvider>
            <Routes>
              <Route path="/review" element={<ReviewSessionPage />} />
            </Routes>
          </CardSyncProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    await answerIncorrectlyAndOpenLeechModal(user);
    await user.click(screen.getByRole('button', { name: '除外' }));
    const badge = await screen.findByRole('button', { name: 'リーチを解除' });

    await user.click(badge);

    await waitFor(() => expect(badge).not.toBeInTheDocument());
    expect(
      (await loadSchedulingRow(card.id, 'vocab_type_reading'))?.isLeech,
    ).toBe(false);
  });
});
