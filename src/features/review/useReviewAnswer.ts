import { useCallback, useEffect, useRef, useState } from 'react';
import { toHiragana } from 'wanakana';
import type { DueItem } from '../../services/review';
import { finalizeReadingAnswer } from '../../lib/japanese/normalize';
import { isReadingTypingMode } from './reviewFlowHelpers';
import { findAnswerWarning } from './findAnswerWarning';
import { useAnswerWarning } from './useAnswerWarning';
import type { ReviewPhase } from './useReviewFocus';
import { buildDueItemKey } from './dueQueueOrder';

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
  const { warning, showWarning, clearWarning, clearWarningOnEdit } =
    useAnswerWarning();
  const startedAtRef = useRef<number | null>(null);
  /** Prompt shown → "Show answer", for the FSRS latency heuristic. */
  const [promptToRevealMs, setPromptToRevealMs] = useState<number | null>(null);
  const currentKey = current ? buildDueItemKey(current) : null;
  /** The item the typed or revealed answer belongs to; null for a fresh
   *  prompt. */
  const [answerKey, setAnswerKey] = useState<string | null>(null);

  // The item on screen went away without being judged (deleted, or edited
  // so its mode no longer applies), so its answer mustn't carry over.
  if (answerKey !== null && answerKey !== currentKey) {
    setAnswerKey(null);
    setTyped('');
    setPhase('prompt');
    setPromptToRevealMs(null);
    clearWarning();
  }

  useEffect(() => {
    if (currentKey && phase === 'prompt' && !isPaused) {
      startedAtRef.current = performance.now();
    }
  }, [currentKey, phase, isPaused]);

  const changeTyped = useCallback(
    (value: string) => {
      clearWarningOnEdit();
      setAnswerKey(currentKey);
      if (current && isReadingTypingMode(current.modeId)) {
        setTyped(toHiragana(value, { IMEMode: true }));
      } else {
        setTyped(value);
      }
    },
    [current, currentKey, clearWarningOnEdit],
  );

  /** Shows a fresh prompt, optionally with an answer already typed. */
  const showPrompt = useCallback(
    (restoredTyped = '') => {
      setTyped(restoredTyped);
      setAnswerKey(null);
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
    (item: DueItem, restoredTyped: string) => {
      setTyped(restoredTyped);
      setAnswerKey(buildDueItemKey(item));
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
    setAnswerKey(currentKey);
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
    warning,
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
