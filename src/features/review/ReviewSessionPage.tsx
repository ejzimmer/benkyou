import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ReviewSessionComplete } from './ReviewSessionComplete';
import { ReviewSessionHeader } from './ReviewSessionHeader';
import { ReviewCard } from './ReviewCard';
import { LeechModal } from './LeechModal';
import { ReviewCardEditModal } from './ReviewCardEditModal';
import { DuplicateCardsModal } from '../cards/DuplicateCardsModal';
import {
  clearReviewSessionTimer,
  useReviewSessionTimerVisibility,
} from './reviewSessionTimer';
import { REVIEW_MODE_LABELS } from './reviewFlowHelpers';
import { useDuplicateReview } from './useDuplicateReview';
import { useEnterToShowAnswer } from './useEnterToShowAnswer';
import { useReviewFocus } from './useReviewFocus';
import { useReviewSession } from './useReviewSession';
import { useReviewCardEditor } from './useReviewCardEditor';
import { removeKeysForCards } from './useWrongKeys';
import { LoadingScreen } from '../../ui/LoadingScreen';
import './ReviewSessionPage.css';

// Session timer and wrong-answer storage are keyed by scope; the whole
// collection is reviewed together.
const SCOPE_KEY = 'all';
const BACK_TO = '/cards';

export function ReviewSessionPage() {
  const navigate = useNavigate();
  useReviewSessionTimerVisibility(SCOPE_KEY);
  const session = useReviewSession(SCOPE_KEY);
  const { current, phase, typed, loading, pendingIncorrectDelay } = session;
  const focus = useReviewFocus(current, phase, pendingIncorrectDelay);
  const duplicates = useDuplicateReview(current, {
    // Checking duplicates is a detour, not thinking time: leaving the clock
    // running would charge the whole visit to prompt→reveal latency and
    // downgrade the FSRS grade. The list also shows the other cards'
    // Japanese, which for `vocab_type_word_from_clue` is this card's answer,
    // so drop the timing signal rather than subtracting the detour.
    onOpen: session.stopClock,
    // The modal's focus trap hands focus back to the badge that opened it,
    // where Enter just re-opens the modal, or to nothing at all if
    // dismissing the last match unmounted that badge.
    onClose: focus.restoreFocus,
    onMerge: (_mergedCard, removedCardIds) => {
      session.updateWrongKeys((prev) =>
        removeKeysForCards(prev, removedCardIds),
      );
    },
  });
  const editor = useReviewCardEditor({
    // Like the duplicate list, the editor shows the answer.
    onOpen: session.stopClock,
    onClose: ({ afterLeech, saved }) => {
      // Backing out of the editor without saving goes back to the leech
      // prompt, which is still waiting on a choice.
      if (afterLeech && saved) session.continueAfterLeechEdit();
      else if (!afterLeech) focus.restoreFocus();
    },
  });

  // The duplicate modal is the one overlay that can open during the prompt
  // phase. Its focus trap doesn't stop a window listener from swallowing
  // Enter on a non-focusable part of it and revealing the answer behind.
  useEnterToShowAnswer(
    phase === 'prompt' &&
      Boolean(current) &&
      !pendingIncorrectDelay &&
      !loading &&
      !duplicates.isOpen &&
      editor.editedCardId === null,
    session.tryShowAnswer,
  );

  // Nothing due and nothing was due this mount either: a direct visit to a
  // review URL with an empty queue (including a refresh on the completion
  // screen), not a session emptying out. There's no completion screen for
  // that, so go back instead of rendering a dead end.
  useEffect(() => {
    if (!loading && !current && !session.hadDueItems) {
      navigate(BACK_TO, { replace: true });
    }
  }, [loading, current, session.hadDueItems, navigate]);

  if (loading) return <LoadingScreen />;

  if (!current) {
    if (session.hadDueItems) {
      return (
        <ReviewSessionComplete
          backTo={BACK_TO}
          scopeKey={SCOPE_KEY}
          onUndoLastJudgement={() => void session.undoJudgement()}
        />
      );
    }
    // The redirect effect above is about to navigate away.
    return null;
  }

  return (
    <div className="page review">
      <ReviewSessionHeader
        isLeech={Boolean(current.isLeech)}
        remainingCount={session.sessionQueue.length - session.wrongCount}
        wrongCount={session.wrongCount}
        duplicateCount={duplicates.matches.length}
        onEdit={() => editor.open(current.card.id)}
        onLeave={() => clearReviewSessionTimer(SCOPE_KEY)}
        onClearLeech={() => void session.clearCurrentLeech()}
        onShowDuplicates={duplicates.open}
        onUndoJudgement={() => void session.undoJudgement()}
      />

      <section className="panel prompt">
        <h2 className="sr-only">{REVIEW_MODE_LABELS[current.modeId]}</h2>
        {pendingIncorrectDelay ? (
          <p className="muted small">次。。。</p>
        ) : (
          <ReviewCard
            item={current}
            phase={phase}
            typed={typed}
            onTypedChange={session.changeTyped}
            warning={session.warning}
            onShowAnswer={session.tryShowAnswer}
            showAnswerButtonRef={focus.showAnswerButtonRef}
            promptFocusToken={focus.promptFocusToken}
            promptRefocusToken={focus.promptRefocusToken}
            answerRefocusToken={focus.answerRefocusToken}
            onJudge={(correct) => void session.judge(correct)}
            onUndoAnswer={session.undoAnswer}
          />
        )}
      </section>

      {duplicates.isOpen && (
        <DuplicateCardsModal
          matches={duplicates.matches}
          dismissed={duplicates.dismissed}
          saving={duplicates.saving}
          error={duplicates.error}
          onSave={(changes) => void duplicates.saveDuplicates(changes)}
          onClose={duplicates.close}
        />
      )}

      {editor.editedCardId !== null && (
        <ReviewCardEditModal
          cardId={editor.editedCardId}
          onClose={editor.close}
          onDone={editor.finish}
        />
      )}

      {session.leechJudgement && editor.editedCardId === null && (
        <LeechModal
          onEdit={() => {
            if (session.leechJudgement)
              editor.open(session.leechJudgement.item.card.id, true);
          }}
          onDelete={() => void session.deleteLeechCard()}
          onDismiss={() => void session.keepLeech()}
        />
      )}
    </div>
  );
}
