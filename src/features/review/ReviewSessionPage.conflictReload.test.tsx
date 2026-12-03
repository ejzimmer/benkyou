import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useSearchParams } from 'react-router-dom';
import { AuthProvider } from '../../lib/auth/AuthContext';
import { ReviewSessionPage } from './ReviewSessionPage';
import {
  prepareJudgement,
  type DueItem,
  type JudgementSnapshot,
} from '../../services/review';
import type { Card } from '../../domain/types';

vi.mock('../../lib/firebase', () => ({
  getFirebaseApp: () => null,
  getFirestoreDb: () => null,
  isFirebaseConfigured: () => false,
}));

const dueItemFor = (word: string): DueItem => ({
  card: {
    id: 'card-1',
    deckId: 'deck-1',
    kind: 'vocabulary',
    content: {
      wordJa: word,
      reading: 'よみ',
      definitionsEn: ['def'],
      images: [],
      exampleSentences: [],
    },
    updatedAt: Temporal.Now.instant().epochMilliseconds,
  } satisfies Card,
  modeId: 'vocab_oral_en',
  due: 0,
  isLeech: false,
});

const getDueQueue = vi.fn();
vi.mock('../../services/review', () => ({
  getDueQueue: (...args: unknown[]) => getDueQueue(...args),
  prepareJudgement: vi.fn(),
  commitJudgement: vi.fn().mockResolvedValue({ becameLeech: false }),
  restoreSchedulingSnapshot: vi.fn(),
  undoLastJudgement: vi.fn(),
}));

// The version bumps once a mid-session sync resolves a conflict; the review
// page should re-fetch the due queue rather than keep showing stale data.
let conflictResolutionVersion = 0;
vi.mock('../../lib/sync/SyncContext', () => ({
  useSync: () => ({
    conflictResolutionVersion,
    syncEditsNow: () => Promise.resolve(),
  }),
}));

function SearchParamsProbe() {
  const [params] = useSearchParams();
  return <div data-testid="url-params">{params.toString()}</div>;
}

describe('ReviewSessionPage reloading its queue', () => {
  beforeEach(() => {
    conflictResolutionVersion = 0;
    getDueQueue.mockReset();
  });

  describe('when a sync conflict resolves mid-session', () => {
    it('reloads the due queue', async () => {
      getDueQueue.mockResolvedValueOnce([dueItemFor('猫')]);

      const { rerender } = render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <Routes>
              <Route path="/review" element={<ReviewSessionPage />} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>,
      );

      await screen.findByText('猫');
      expect(getDueQueue).toHaveBeenCalledTimes(1);

      // Simulate a conflict resolving mid-session with a merged card version.
      getDueQueue.mockResolvedValueOnce([dueItemFor('犬')]);
      conflictResolutionVersion = 1;

      rerender(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <Routes>
              <Route path="/review" element={<ReviewSessionPage />} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>,
      );

      await waitFor(() => expect(getDueQueue).toHaveBeenCalledTimes(2));
      expect(await screen.findByText('犬')).toBeInTheDocument();
    });

    it('waits until the answer on screen is judged', async () => {
      getDueQueue.mockResolvedValueOnce([dueItemFor('猫')]);
      const user = userEvent.setup();

      const { rerender } = render(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <Routes>
              <Route path="/review" element={<ReviewSessionPage />} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>,
      );

      await screen.findByText('猫');
      expect(getDueQueue).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('button', { name: /答えを見る/ }));
      expect(
        await screen.findByRole('button', { name: /^正解$/ }),
      ).toBeInTheDocument();

      // A conflict resolves in the background while the answer is on screen —
      // must not yank it away from the user mid-judgement.
      getDueQueue.mockResolvedValueOnce([dueItemFor('犬')]);
      conflictResolutionVersion = 1;
      rerender(
        <MemoryRouter initialEntries={['/review']}>
          <AuthProvider>
            <Routes>
              <Route path="/review" element={<ReviewSessionPage />} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>,
      );

      expect(getDueQueue).toHaveBeenCalledTimes(1);
      expect(screen.getByText('猫')).toBeInTheDocument();

      // Judging the card returns to the prompt phase, which flushes the
      // deferred reload.
      await user.click(screen.getByRole('button', { name: /^正解$/ }));

      await waitFor(() => expect(getDueQueue).toHaveBeenCalledTimes(2));
      expect(await screen.findByText('犬')).toBeInTheDocument();
    });

    it("doesn't replay a resumed answer from the address again", async () => {
      const snapshot: JudgementSnapshot = {
        schedulingRow: {
          id: 's1',
          cardId: 'card-1',
          modeId: 'vocab_oral_en',
          fsrs: {} as unknown as JudgementSnapshot['schedulingRow']['fsrs'],
          due: 0,
          isLeech: false,
          updatedAt: 0,
        },
      };
      vi.mocked(prepareJudgement).mockResolvedValue(snapshot);
      const user = userEvent.setup();

      getDueQueue.mockResolvedValueOnce([dueItemFor('猫')]);

      const { rerender } = render(
        <MemoryRouter
          initialEntries={[
            '/review?resumeCardId=card-1&resumeModeId=vocab_oral_en&resumePhase=answer&resumeTyped=foo',
          ]}
        >
          <AuthProvider>
            <Routes>
              <Route path="/review" element={<ReviewSessionPage />} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>,
      );

      // Resumes straight into the answer phase, as intended.
      expect(
        await screen.findByRole('button', { name: /^正解$/ }),
      ).toBeInTheDocument();

      // Grade it: queue empties and phase returns to "prompt".
      await user.click(screen.getByRole('button', { name: /^正解$/ }));
      await screen.findByText('全カードやり終わった!');

      // A later mid-session conflict reload happens to find the same card+mode
      // due again (e.g. requeued elsewhere) — the stale resumePhase=answer /
      // resumeTyped=foo from the URL must not be replayed a second time.
      getDueQueue.mockResolvedValueOnce([dueItemFor('猫')]);
      conflictResolutionVersion = 1;
      rerender(
        <MemoryRouter
          initialEntries={[
            '/review?resumeCardId=card-1&resumeModeId=vocab_oral_en&resumePhase=answer&resumeTyped=foo',
          ]}
        >
          <AuthProvider>
            <Routes>
              <Route path="/review" element={<ReviewSessionPage />} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>,
      );

      await waitFor(() => expect(getDueQueue).toHaveBeenCalledTimes(2));
      expect(
        screen.getByRole('button', { name: /答えを見る/ }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /^正解$/ }),
      ).not.toBeInTheDocument();
    });
  });

  describe('resuming from the address', () => {
    it('takes the resume details out of the address once used', async () => {
      // Reproduces the reported bug: after returning from card edit, the
      // resumeCardId/resumeModeId/resumePhase/resumeTyped params used to stay
      // in the URL for the rest of the session. Refreshing the page later —
      // a full remount, which resets the in-memory "already applied" guard —
      // would then replay that stale answer-phase state onto whatever card
      // happened to be due at that point.
      const snapshot: JudgementSnapshot = {
        schedulingRow: {
          id: 's1',
          cardId: 'card-1',
          modeId: 'vocab_oral_en',
          fsrs: {} as unknown as JudgementSnapshot['schedulingRow']['fsrs'],
          due: 0,
          isLeech: false,
          updatedAt: 0,
        },
      };
      vi.mocked(prepareJudgement).mockResolvedValue(snapshot);
      getDueQueue.mockResolvedValueOnce([dueItemFor('猫')]);

      render(
        <MemoryRouter
          initialEntries={[
            '/review?resumeCardId=card-1&resumeModeId=vocab_oral_en&resumePhase=answer&resumeTyped=foo',
          ]}
        >
          <AuthProvider>
            <Routes>
              <Route
                path="/review"
                element={
                  <>
                    <ReviewSessionPage />
                    <SearchParamsProbe />
                  </>
                }
              />
            </Routes>
          </AuthProvider>
        </MemoryRouter>,
      );

      // Resumes straight into the answer phase, as intended.
      expect(
        await screen.findByRole('button', { name: /^正解$/ }),
      ).toBeInTheDocument();

      // Once applied, the resume params must be gone from the URL — otherwise
      // a browser refresh (a fresh mount) would read them again.
      await waitFor(() => {
        expect(screen.getByTestId('url-params').textContent).toBe('');
      });
    });
  });
});
