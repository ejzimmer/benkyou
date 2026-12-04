import { useEffect } from 'react';

/**
 * Tracks elapsed wall-clock time (paused while the tab is hidden) and a count
 * of cards judged correct for one review session, keyed by `scopeKey`
 * (currently always "all", the whole-collection review). Backed by `sessionStorage`
 * rather than component state so it survives a remount of `ReviewSessionPage`
 * mid-session — a browser refresh, or navigating away to edit a card and
 * back. A session's entry is only cleared by an explicit "Exit review"
 * action (see the callers of `clearReviewSessionTimer`), so a mid-session
 * remount always finds it and resumes rather than starting over.
 */
type TimerState = {
  accumulatedMs: number;
  /** Epoch ms when the current running segment began, or null while paused. */
  runningSince: number | null;
  reviewedCount: number;
};

const STORAGE_PREFIX = 'benkyou:reviewSessionTimer:';

function buildStorageKey(scopeKey: string): string {
  return `${STORAGE_PREFIX}${scopeKey}`;
}

function readState(scopeKey: string): TimerState | null {
  try {
    const raw = sessionStorage.getItem(buildStorageKey(scopeKey));
    return raw ? (JSON.parse(raw) as TimerState) : null;
  } catch {
    return null;
  }
}

function writeState(scopeKey: string, state: TimerState) {
  try {
    sessionStorage.setItem(buildStorageKey(scopeKey), JSON.stringify(state));
  } catch {
    // Storage unavailable (private browsing, quota) — the session just
    // won't have a duration/count to show at the end.
  }
}

function isHidden(): boolean {
  return (
    typeof document !== 'undefined' && document.visibilityState === 'hidden'
  );
}

/** Starts a fresh timer for this scope, replacing any prior state. */
export function startReviewSessionTimer(scopeKey: string) {
  writeState(scopeKey, {
    accumulatedMs: 0,
    reviewedCount: 0,
    runningSince: isHidden() ? null : Temporal.Now.instant().epochMilliseconds,
  });
}

/**
 * Picks a timer for this scope back up (e.g. returning from editing a card
 * mid-session) instead of starting from zero. Returns false if there's
 * nothing stored to resume, so the caller can start a fresh one instead.
 */
export function resumeReviewSessionTimerIfPresent(scopeKey: string): boolean {
  const state = readState(scopeKey);
  if (!state) return false;
  if (state.runningSince == null && !isHidden()) {
    writeState(scopeKey, {
      ...state,
      runningSince: Temporal.Now.instant().epochMilliseconds,
    });
  }
  return true;
}

export function pauseReviewSessionTimer(scopeKey: string) {
  const state = readState(scopeKey);
  if (!state || state.runningSince == null) return;
  writeState(scopeKey, {
    ...state,
    accumulatedMs:
      state.accumulatedMs +
      (Temporal.Now.instant().epochMilliseconds - state.runningSince),
    runningSince: null,
  });
}

export function unpauseReviewSessionTimer(scopeKey: string) {
  const state = readState(scopeKey);
  if (!state || state.runningSince != null) return;
  writeState(scopeKey, {
    ...state,
    runningSince: Temporal.Now.instant().epochMilliseconds,
  });
}

export function incrementReviewedCount(scopeKey: string) {
  const state = readState(scopeKey);
  if (!state) return;
  writeState(scopeKey, { ...state, reviewedCount: state.reviewedCount + 1 });
}

export function decrementReviewedCount(scopeKey: string) {
  const state = readState(scopeKey);
  if (!state) return;
  writeState(scopeKey, {
    ...state,
    reviewedCount: Math.max(0, state.reviewedCount - 1),
  });
}

export function getReviewSessionElapsedMs(scopeKey: string): number {
  const state = readState(scopeKey);
  if (!state) return 0;
  const running =
    state.runningSince != null
      ? Temporal.Now.instant().epochMilliseconds - state.runningSince
      : 0;
  return state.accumulatedMs + running;
}

export function getReviewedCount(scopeKey: string): number {
  return readState(scopeKey)?.reviewedCount ?? 0;
}

/** Ends this scope's session — the next mount will start a fresh timer instead of resuming this one. */
export function clearReviewSessionTimer(scopeKey: string) {
  try {
    sessionStorage.removeItem(buildStorageKey(scopeKey));
  } catch {
    // ignore
  }
}

/** Pauses/resumes the named session timer while the tab is hidden/visible. */
export function useReviewSessionTimerVisibility(scopeKey: string) {
  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === 'hidden') {
        pauseReviewSessionTimer(scopeKey);
      } else {
        unpauseReviewSessionTimer(scopeKey);
      }
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [scopeKey]);
}
