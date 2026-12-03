import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewSessionComplete } from './ReviewSessionComplete';
import {
  incrementReviewedCount,
  resumeReviewSessionTimerIfPresent,
  startReviewSessionTimer,
} from './reviewSessionTimer';

const syncEditsNow = vi.fn(async () => {});

vi.mock('../../lib/sync/SyncContext', () => ({
  useSync: () => ({ syncEditsNow }),
}));

vi.mock('../../lib/auth/AuthContext', () => ({
  useAuth: () => ({ user: null, offlineOnly: true }),
}));

describe('ReviewSessionComplete', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('leaving the finished screen', () => {
    it('clears the session timer via the ホーム link', async () => {
      const user = userEvent.setup();
      startReviewSessionTimer('deck-1');
      incrementReviewedCount('deck-1');
      expect(resumeReviewSessionTimerIfPresent('deck-1')).toBe(true);

      render(
        <MemoryRouter>
          <ReviewSessionComplete
            backTo="/"
            scopeKey="deck-1"
            onUndoLastJudgement={() => {}}
          />
        </MemoryRouter>,
      );
      await user.click(screen.getByRole('link', { name: 'ホーム' }));

      expect(resumeReviewSessionTimerIfPresent('deck-1')).toBe(false);
    });

    it('clears the session timer via the back chevron', async () => {
      const user = userEvent.setup();
      startReviewSessionTimer('deck-1');
      incrementReviewedCount('deck-1');

      render(
        <MemoryRouter>
          <ReviewSessionComplete
            backTo="/"
            scopeKey="deck-1"
            onUndoLastJudgement={() => {}}
          />
        </MemoryRouter>,
      );
      await user.click(screen.getByRole('link', { name: '復習を終了' }));

      expect(resumeReviewSessionTimerIfPresent('deck-1')).toBe(false);
    });
  });

  describe('reaching the finished screen', () => {
    it('shows the elapsed minutes and reviewed count', () => {
      startReviewSessionTimer('deck-1');
      for (let i = 0; i < 12; i++) incrementReviewedCount('deck-1');
      vi.spyOn(Temporal.Now, 'instant').mockReturnValue(
        Temporal.Now.instant().add({ minutes: 3, seconds: 20 }),
      );

      render(
        <MemoryRouter>
          <ReviewSessionComplete
            backTo="/"
            scopeKey="deck-1"
            onUndoLastJudgement={() => {}}
          />
        </MemoryRouter>,
      );

      expect(screen.getByText('3分で12枚を復習しました')).toBeInTheDocument();
    });

    it("uploads the session's judgements", () => {
      render(
        <MemoryRouter>
          <ReviewSessionComplete
            backTo="/"
            scopeKey="all"
            onUndoLastJudgement={() => {}}
          />
        </MemoryRouter>,
      );

      expect(syncEditsNow).toHaveBeenCalledTimes(1);
    });

    it('uploads only once, however often it re-renders', () => {
      syncEditsNow.mockClear();
      const { rerender } = render(
        <MemoryRouter>
          <ReviewSessionComplete
            backTo="/"
            scopeKey="all"
            onUndoLastJudgement={() => {}}
          />
        </MemoryRouter>,
      );
      expect(syncEditsNow).toHaveBeenCalledTimes(1);

      rerender(
        <MemoryRouter>
          <ReviewSessionComplete
            backTo="/decks/1"
            scopeKey="all"
            onUndoLastJudgement={() => {}}
          />
        </MemoryRouter>,
      );

      expect(syncEditsNow).toHaveBeenCalledTimes(1);
    });
  });
});
