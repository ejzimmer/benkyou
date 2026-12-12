import { useEffect, useRef } from 'react';
import type { DueItem } from '../../services/review';
import { useScrollShadow } from '../../ui/useScrollShadow';
import { ReviewFooter } from './ReviewFooter';
import {
  getAlternateAnswersFor,
  answersMatch,
  differsOnlyByPunctuation,
  getDisplayedCorrectAnswer,
  requiresTyping,
} from './reviewFlowHelpers';
import { getReviewModeView } from './reviewModeViews';
import './ReviewSessionAnswerPanel.css';

export type ReviewSessionAnswerPanelProps = {
  item: DueItem;
  typed: string;
  expected: string;
  onJudge: (correct: boolean) => void;
  onUndoAnswer: () => void;
  /**
   * Whether "Show answer" lives on the question side for this mode (oral
   * modes, or a construction gap typed inline in the question sentence —
   * see `answersOnQuestionSide`). On the stacked mobile layout these
   * modes flip the question card over to reveal this panel, so it needs
   * its own way back even when there's no typed answer to retry.
   */
  showFlipBack?: boolean;
  /**
   * Whether the answer is actually revealed right now. The panel stays
   * mounted (opacity-hidden + inert) even while still on the prompt side, so
   * this must gate the focus effect below — otherwise it'd steal focus onto
   * the (hidden) Correct/Incorrect buttons on every keystroke in the typing
   * input, since `typed` changes on each one. Defaults to true so a panel
   * rendered on its own (as in tests) keeps its original focus-on-mount
   * behaviour.
   */
  active?: boolean;
  /**
   * Bumped when focus has to come back to the grading controls without
   * anything else changing — closing the duplicate modal, whose focus trap
   * otherwise hands focus back to the badge that opened it (or to nothing,
   * if dismissing the last match unmounted that badge).
   */
  refocusToken?: number;
};

export function ReviewSessionAnswerPanel({
  item,
  typed,
  expected,
  onJudge,
  onUndoAnswer,
  showFlipBack = false,
  active = true,
  refocusToken = 0,
}: ReviewSessionAnswerPanelProps) {
  const { card, modeId: m } = item;
  const typingMode = requiresTyping(m);
  const answerContentRef = useScrollShadow<HTMLDivElement>();
  const correctBtnRef = useRef<HTMLButtonElement>(null);
  const incorrectBtnRef = useRef<HTMLButtonElement>(null);
  const answeredCorrectly = answersMatch(
    m,
    typed,
    expected,
    getAlternateAnswersFor(card, m),
  );
  // When `expected` lists "/"-separated alternates, show just the one the
  // learner actually matched — the raw "A/B" isn't itself an answer anyone
  // typed, and a reading/furigana meant for one alternate would otherwise be
  // shown stacked over both.
  // An answer accepted as the other politeness level (食べます for 食べる)
  // is shown in the form the learner used, with its reading to match.
  const displayExpected = getDisplayedCorrectAnswer(m, typed, expected, card);
  const view = getReviewModeView(card, m);
  // A comma between the parts of a multi-part answer is content, not
  // punctuation: "猫犬" for "猫, 犬" is wrong, not a punctuation slip. A
  // single-part answer can still contain a literal comma (はい、そうです).
  const isMultiPartAnswer = view?.hasMultiPartAnswer ?? false;

  useEffect(() => {
    if (!active) return;
    // Typed answers default focus to Correct when right (or only punctuation is
    // off); otherwise Incorrect. Oral answers always default to Correct.
    const focusCorrect =
      !typingMode ||
      answeredCorrectly ||
      (!isMultiPartAnswer && differsOnlyByPunctuation(typed, expected));
    if (focusCorrect) {
      correctBtnRef.current?.focus({ preventScroll: true });
    } else {
      incorrectBtnRef.current?.focus({ preventScroll: true });
    }
  }, [
    active,
    typingMode,
    answeredCorrectly,
    isMultiPartAnswer,
    typed,
    expected,
    refocusToken,
  ]);

  const answerControls = (
    <ReviewFooter>
      <button
        ref={correctBtnRef}
        type="button"
        className="btn good"
        aria-label="正解"
        onClick={() => onJudge(true)}
      >
        <span className="maru-mark" aria-hidden="true" />
      </button>
      <button
        ref={incorrectBtnRef}
        type="button"
        className="btn bad"
        aria-label="不正解"
        onClick={() => onJudge(false)}
      >
        <span className="cross-mark" aria-hidden="true" />
      </button>
      {(typingMode || showFlipBack) && (
        <button
          type="button"
          className="btn secondary"
          aria-label="やり直す"
          onClick={() => onUndoAnswer()}
        >
          やり直す
        </button>
      )}
    </ReviewFooter>
  );

  return (
    <div className="answer-block stack">
      <div className="answer-content stack" ref={answerContentRef}>
        {view?.renderAnswer({
          typed,
          expected: displayExpected,
          answeredCorrectly,
        })}
      </div>

      {answerControls}
    </div>
  );
}
