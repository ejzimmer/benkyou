import { useCallback, useEffect, useRef, useState } from 'react';
import { toHiragana } from 'wanakana';
import type { DueItem } from '../../services/review';
import { finalizeReadingAnswer } from '../../lib/japanese/normalize';
import { isReadingTypingMode } from './reviewFlowHelpers';
import { findAnswerWarning } from './findAnswerWarning';
import { useAnswerWarning } from './useAnswerWarning';
import type { ReviewPhase } from './useReviewFocus';

/**
 * The answer to the card at the front of the queue: what's typed, whether
 * it's been revealed, and the prompt→reveal time that grading it needs. `isPaused` stops the prompt→reveal clock, for the moment between
 * an incorrect answer and the next card.
 */
export function useReviewAnswer(
  current: DueItem | undefined,
  isPaused: boolean,
) {
  const [phase, setPhase] = useState<ReviewPhase>('prompt');
  const [typed, setTyped] = useState('');
  const { warningFlags, showWarning, clearWarning, clearWarningOnEdit } =
    useAnswerWarning();
  const startedAtRef = useRef<number | null>(null);
  /** Prompt shown → "Show answer", for the FSRS latency heuristic. */
  const [promptToRevealMs, setPromptToRevealMs] = useState<number | null>(null);

  useEffect(() => {
    if (current && phase === 'prompt' && !isPaused) {
      startedAtRef.current = performance.now();
    }
  }, [current, phase, isPaused]);

  const changeTyped = useCallback(
    (value: string) => {
      clearWarningOnEdit();
      if (current && isReadingTypingMode(current.modeId)) {
        setTyped(toHiragana(value, { IMEMode: true }));
      } else {
        setTyped(value);
      }
    },
    [current, clearWarningOnEdit],
  );

  /** Shows a fresh prompt, optionally with an answer already typed. */
  const showPrompt = useCallback(
    (restoredTyped = '') => {
      setTyped(restoredTyped);
      clearWarning();
      startedAtRef.current = null;
      setPromptToRevealMs(null);
      setPhase('prompt');
    },
    [clearWarning],
  );

  /** Shows the answer side with no prompt→reveal timing: `null` grades a
   *  correct answer neutrally. */
  const showRestoredAnswer = useCallback(
    (restoredTyped: string) => {
      setTyped(restoredTyped);
      clearWarning();
      startedAtRef.current = null;
      setPromptToRevealMs(null);
      setPhase('answer');
    },
    [clearWarning],
  );

  function tryShowAnswer() {
    if (!current) return;
    let finalTyped = typed;
    if (isReadingTypingMode(current.modeId) && typed) {
      finalTyped = finalizeReadingAnswer(typed);
      if (finalTyped !== typed) setTyped(finalTyped);
    }
    const warning = findAnswerWarning(current.card, current.modeId, finalTyped);
    showWarning(warning);
    if (warning) return;
    const startedAt = startedAtRef.current;
    const elapsed =
      startedAt != null ? Math.round(performance.now() - startedAt) : null;
    setPromptToRevealMs(elapsed);
    setPhase('answer');
  }

  function undoAnswer() {
    setPhase('prompt');
    setPromptToRevealMs(null);
    clearWarning();
  }

  return {
    phase,
    typed,
    warningFlags,
    showWarning,
    promptToRevealMs,
    changeTyped,
    showPrompt,
    showRestoredAnswer,
    tryShowAnswer,
    undoAnswer,
    /** Drops the prompt→reveal timing, for a detour that isn't thinking time. */
    stopClock: () => {
      startedAtRef.current = null;
    },
  };
}
