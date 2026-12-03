import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearReviewSessionTimer,
  decrementReviewedCount,
  getReviewedCount,
  getReviewSessionElapsedMs,
  incrementReviewedCount,
  pauseReviewSessionTimer,
  resumeReviewSessionTimerIfPresent,
  startReviewSessionTimer,
  unpauseReviewSessionTimer,
} from './reviewSessionTimer';

function setNow(ms: number) {
  vi.spyOn(Temporal.Now, 'instant').mockReturnValue(
    Temporal.Instant.fromEpochMilliseconds(ms),
  );
}

describe('reviewSessionTimer', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('while running', () => {
    it('adds up elapsed time', () => {
      setNow(0);
      startReviewSessionTimer('all');
      setNow(5_000);
      expect(getReviewSessionElapsedMs('all')).toBe(5_000);
    });

    it('stops while paused and carries on once unpaused', () => {
      setNow(0);
      startReviewSessionTimer('all');
      setNow(5_000);
      pauseReviewSessionTimer('all');
      setNow(60_000);
      expect(getReviewSessionElapsedMs('all')).toBe(5_000);

      unpauseReviewSessionTimer('all');
      setNow(63_000);
      expect(getReviewSessionElapsedMs('all')).toBe(8_000);
    });
  });

  describe('resuming', () => {
    it('picks up a stored session where it left off', () => {
      setNow(0);
      startReviewSessionTimer('deck-1');
      incrementReviewedCount('deck-1');
      setNow(10_000);
      pauseReviewSessionTimer('deck-1');

      const resumed = resumeReviewSessionTimerIfPresent('deck-1');

      expect(resumed).toBe(true);
      expect(getReviewedCount('deck-1')).toBe(1);
      setNow(12_000);
      expect(getReviewSessionElapsedMs('deck-1')).toBe(12_000);
    });

    it('reports that there was nothing to resume', () => {
      expect(resumeReviewSessionTimerIfPresent('never-started')).toBe(false);
    });

    it('carries a running timer across a page refresh', () => {
      setNow(0);
      startReviewSessionTimer('deck-1');
      incrementReviewedCount('deck-1');
      setNow(4_000);
      // Simulates a refresh: nothing runs between the two calls except time
      // passing — `resumeReviewSessionTimerIfPresent` (what a fresh mount
      // calls) must find the still-running timer and keep counting from
      // where it left off, not reset it.
      expect(resumeReviewSessionTimerIfPresent('deck-1')).toBe(true);
      expect(getReviewedCount('deck-1')).toBe(1);
      expect(getReviewSessionElapsedMs('deck-1')).toBe(4_000);
    });
  });

  describe('starting', () => {
    it('replaces any earlier session for the scope', () => {
      setNow(0);
      startReviewSessionTimer('all');
      incrementReviewedCount('all');
      setNow(30_000);

      startReviewSessionTimer('all');

      expect(getReviewedCount('all')).toBe(0);
      expect(getReviewSessionElapsedMs('all')).toBe(0);
    });
  });

  describe('clearing', () => {
    it('ends the session, so the next one starts fresh', () => {
      setNow(0);
      startReviewSessionTimer('deck-1');
      incrementReviewedCount('deck-1');
      setNow(5_000);

      clearReviewSessionTimer('deck-1');

      expect(resumeReviewSessionTimerIfPresent('deck-1')).toBe(false);
      expect(getReviewedCount('deck-1')).toBe(0);
      expect(getReviewSessionElapsedMs('deck-1')).toBe(0);
    });
  });

  describe('counting reviews', () => {
    it('keeps a separate count per scope that never goes below zero', () => {
      startReviewSessionTimer('all');
      startReviewSessionTimer('deck-2');
      incrementReviewedCount('all');
      incrementReviewedCount('all');

      expect(getReviewedCount('all')).toBe(2);
      expect(getReviewedCount('deck-2')).toBe(0);

      decrementReviewedCount('all');
      decrementReviewedCount('all');
      decrementReviewedCount('all');

      expect(getReviewedCount('all')).toBe(0);
    });
  });
});
