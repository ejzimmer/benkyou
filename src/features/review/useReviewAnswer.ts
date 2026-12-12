import { useCallback, useEffect, useRef, useState } from 'react';
import { toHiragana } from 'wanakana';
import {
  prepareJudgement,
  restoreSchedulingSnapshot,
  type DueItem,
  type JudgementSnapshot,
} from '../../services/review';
import { finalizeReadingAnswer } from '../../lib/japanese/normalize';
import { isReadingTypingMode } from './reviewFlowHelpers';
import { findAnswerWarning } from './findAnswerWarning';
import { useAnswerWarning } from './useAnswerWarning';
import type { ReviewPhase } from './useReviewFocus';

/**
 * The answer to the card at the front of the queue: what's typed, whether
 * it's been revealed, and the timing and scheduling snapshot that grading it
 * needs. `isPaused` stops the prompt→reveal clock, for the moment between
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
  const [snapshot, setSnapshot] = useState<JudgementSnapshot | null>(null);
  /** Prompt shown → "Show answer", for the FSRS latency heuristic. */
  const [promptToRevealMs, setPromptToRevealMs] = useState<number | null>(null);
  const revealingRef = useRef(false);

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
      setSnapshot(null);
      setPromptToRevealMs(null);
      setPhase('prompt');
    },
    [clearWarning],
  );

  /** Shows the answer side for an already-prepared judgement, with no
   *  prompt→reveal timing: `null` grades a correct answer neutrally. */
  const showRestoredAnswer = useCallback(
    (restoredTyped: string, restoredSnapshot: JudgementSnapshot) => {
      setTyped(restoredTyped);
      clearWarning();
      startedAtRef.current = null;
      setSnapshot(restoredSnapshot);
      setPromptToRevealMs(null);
      setPhase('answer');
    },
    [clearWarning],
  );

  async function tryShowAnswer() {
    if (!current || revealingRef.current) return;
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
    revealingRef.current = true;
    try {
      const snap = await prepareJudgement(current.card.id, current.modeId);
      setPromptToRevealMs(elapsed);
      setSnapshot(snap);
      setPhase('answer');
    } finally {
      revealingRef.current = false;
    }
  }

  async function undoAnswer() {
    if (snapshot) await restoreSchedulingSnapshot(snapshot);
    setPhase('prompt');
    setSnapshot(null);
    setPromptToRevealMs(null);
    clearWarning();
  }

  return {
    phase,
    typed,
    warningFlags,
    showWarning,
    snapshot,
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
