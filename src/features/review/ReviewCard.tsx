import type { RefObject } from 'react';
import type { DueItem } from '../../services/review';
import { ScrollShadow } from '../../ui/ScrollShadow';
import { useScrollShadow } from '../../ui/useScrollShadow';
import { ReviewSessionAnswerPanel } from './ReviewSessionAnswerPanel';
import { ReviewSessionPromptBody } from './ReviewSessionPromptBody';
import { ReviewFooter } from './ReviewFooter';
import { ShowAnswerButton } from './ShowAnswerButton';
import {
  getExpectedAnswer,
  showAnswerOnQuestionSide,
} from './reviewFlowHelpers';
import { usePhoneReviewLayout } from './usePhoneReviewLayout';
import type { AnswerWarningFlags } from './useAnswerWarning';
import type { ReviewPhase } from './useReviewFocus';
import './ReviewCard.css';

export type ReviewCardProps = {
  item: DueItem;
  phase: ReviewPhase;
  typed: string;
  onTypedChange: (value: string) => void;
  warningFlags: AnswerWarningFlags;
  onShowAnswer: () => void;
  showAnswerButtonRef: RefObject<HTMLButtonElement | null>;
  promptFocusToken: number;
  promptRefocusToken: number;
  answerRefocusToken: number;
  onJudge: (correct: boolean) => void;
  onUndoAnswer: () => void;
};

/** The two-sided review card: the question on one side, and the answer
 *  prompt and revealed answer on the other. On a phone it's one card that
 *  flips. */
export function ReviewCard({
  item,
  phase,
  typed,
  onTypedChange,
  warningFlags,
  onShowAnswer,
  showAnswerButtonRef,
  promptFocusToken,
  promptRefocusToken,
  answerRefocusToken,
  onJudge,
  onUndoAnswer,
}: ReviewCardProps) {
  const isPhoneLayout = usePhoneReviewLayout();
  const questionContentRef = useScrollShadow<HTMLDivElement>();
  const isRevealed = phase === 'answer';
  const buttonOnQuestionSide =
    isPhoneLayout || showAnswerOnQuestionSide(item.card, item.modeId);
  const frontFaceHidden = isPhoneLayout && isRevealed;
  const promptProps = {
    item,
    typed,
    onTypedChange,
    ...warningFlags,
    onTypedSubmit: onShowAnswer,
    promptFocusToken,
    promptRefocusToken,
  };
  const answerPromptBody = (
    <ReviewSessionPromptBody {...promptProps} column="answer" />
  );

  return (
    <div className={`review-columns${isRevealed ? ' is-flipped' : ''}`}>
      <div
        className="review-question"
        aria-hidden={frontFaceHidden}
        inert={frontFaceHidden}
      >
        <div className="review-question-content" ref={questionContentRef}>
          <ReviewSessionPromptBody
            {...promptProps}
            revealed={isRevealed}
            column="question"
          />
        </div>
        {isPhoneLayout && (
          <div className="review-answer-prompt review-front-answer">
            <div className="stack">{answerPromptBody}</div>
          </div>
        )}
        {buttonOnQuestionSide ? (
          // For oral modes and an inline-gap construction, all of the user's
          // interaction (speaking, or typing the gap) happens on this side,
          // as it does for every mode on a phone, where this side is the
          // front of a single flip card. The button that advances past it
          // lives here too, pinned to the bottom and scrolled behind by
          // `.review-question-content`'s own overflow. Once the answer is
          // revealed this collapses to an invisible, inert spacer; the
          // Correct/Incorrect controls that replace it live in the answer
          // card's revealed layer regardless of which side the button was on.
          <ReviewFooter
            className={isRevealed ? 'review-footer-spacer' : undefined}
            aria-hidden={isRevealed}
          >
            <ShowAnswerButton
              ref={showAnswerButtonRef}
              onClick={onShowAnswer}
              inert={isRevealed}
            />
          </ReviewFooter>
        ) : (
          // Invisible twin of `.review-footer`: reserves the same space the
          // answer card's real footer takes, so this card's text centers at
          // the same height as the answer's.
          <ReviewFooter className="review-footer-spacer" aria-hidden>
            <span className="btn">答えを見る</span>
          </ReviewFooter>
        )}
      </div>
      <div className="review-answer">
        {/* Both layers stay mounted throughout: revealing the answer fades
            the answer layer in over the prompt layer rather than swapping
            them, so the card never has to resize. */}
        <div
          className="review-answer-stack"
          key={`${item.card.id}:${item.modeId}`}
        >
          {!isPhoneLayout && (
            <div
              className={`review-answer-prompt${isRevealed ? ' is-hidden' : ''}`}
              aria-hidden={isRevealed}
              inert={isRevealed}
            >
              <ScrollShadow className="stack">{answerPromptBody}</ScrollShadow>
              {buttonOnQuestionSide ? (
                // The real button lives on the question side for this mode
                // (see above). Reserve the same footer space here so this
                // card's content still centers at the same height as the
                // question card's.
                <ReviewFooter className="review-footer-spacer" aria-hidden>
                  <span className="btn">答えを見る</span>
                </ReviewFooter>
              ) : (
                <ReviewFooter>
                  <ShowAnswerButton
                    ref={showAnswerButtonRef}
                    onClick={onShowAnswer}
                  />
                </ReviewFooter>
              )}
            </div>
          )}

          <div
            className={`review-answer-revealed${isRevealed ? ' is-visible' : ''}`}
            aria-hidden={!isRevealed}
            inert={!isRevealed}
          >
            <ReviewSessionAnswerPanel
              item={item}
              typed={typed}
              expected={getExpectedAnswer(item.card, item.modeId)}
              onJudge={onJudge}
              onUndoAnswer={onUndoAnswer}
              active={isRevealed}
              refocusToken={answerRefocusToken}
              showFlipBack={buttonOnQuestionSide}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
