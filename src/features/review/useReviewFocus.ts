import { useEffect, useRef, useState } from 'react';
import type { DueItem } from '../../services/review';
import { requiresTyping } from './reviewFlowHelpers';

export type ReviewPhase = 'prompt' | 'answer';

/**
 * Where keyboard focus goes as a review moves between prompt and answer. The
 * prompt and answer layers stay mounted throughout (so revealing the answer
 * never resizes the card), so autofocus effects inside them can't rely on
 * remounting and are driven by the tokens here instead.
 */
export function useReviewFocus(
  current: DueItem | undefined,
  phase: ReviewPhase,
  pendingIncorrectDelay: boolean,
) {
  const showAnswerButtonRef = useRef<HTMLButtonElement>(null);
  /** Bumped every time the prompt (re-)becomes the active side, including a
   *  return to the same card and mode (Undo answer, Undo last judgement),
   *  which wouldn't otherwise change the typing input's focusKey. */
  const [promptFocusToken, setPromptFocusToken] = useState(0);
  const [previousPhase, setPreviousPhase] = useState(phase);
  if (phase !== previousPhase) {
    setPreviousPhase(phase);
    if (phase === 'prompt') setPromptFocusToken((n) => n + 1);
  }
  /** Focus-only counterpart to `promptFocusToken` (see the prop's doc on
   *  `ReviewSessionPromptBody`). Separate from the answer panel's token
   *  because both layers stay mounted: bumping the prompt's while the answer
   *  is showing would pull focus back onto the (inert) typing input. */
  const [promptRefocusToken, setPromptRefocusToken] = useState(0);
  const [answerRefocusToken, setAnswerRefocusToken] = useState(0);

  useEffect(() => {
    if (
      phase === 'prompt' &&
      current &&
      !pendingIncorrectDelay &&
      !requiresTyping(current.modeId)
    ) {
      showAnswerButtonRef.current?.focus({ preventScroll: true });
    }
  }, [phase, current, pendingIncorrectDelay]);

  /** Puts focus back on whatever the user was answering with, after an
   *  overlay's focus trap handed it somewhere useless. */
  function restoreFocus() {
    if (!current || pendingIncorrectDelay) return;
    if (phase === 'answer') {
      setAnswerRefocusToken((n) => n + 1);
      return;
    }
    if (requiresTyping(current.modeId)) {
      // Focus only: `promptFocusToken` would also restart the prompt, and
      // with it collapse a hint disclosure the user has open.
      setPromptRefocusToken((n) => n + 1);
    } else {
      showAnswerButtonRef.current?.focus({ preventScroll: true });
    }
  }

  return {
    showAnswerButtonRef,
    promptFocusToken,
    promptRefocusToken,
    answerRefocusToken,
    restoreFocus,
  };
}
