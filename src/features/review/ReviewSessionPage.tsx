import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toHiragana } from 'wanakana';
import {
  commitJudgement,
  getDueQueue,
  prepareJudgement,
  requeueAfterIncorrect,
  restoreSchedulingSnapshot,
  undoLastJudgement,
  type DueItem,
  type JudgementSnapshot,
} from '../../services/review';
import { clearLeech, deleteCard, markLeech } from '../../services/cards';
import { useSync } from '../../lib/sync/SyncContext';
import { finalizeReadingAnswer } from '../../lib/japanese/normalize';
import { ReviewSessionComplete } from './ReviewSessionComplete';
import { ReviewSessionHeader } from './ReviewSessionHeader';
import { ReviewCard } from './ReviewCard';
import { LeechModal } from './LeechModal';
import { DuplicateCardsModal } from '../cards/DuplicateCardsModal';
import {
  clearReviewSessionTimer,
  decrementReviewedCount,
  incrementReviewedCount,
  resumeReviewSessionTimerIfPresent,
  startReviewSessionTimer,
  useReviewSessionTimerVisibility,
} from './reviewSessionTimer';
import { readWrongKeys } from './reviewWrongKeys';
import {
  isReadingTypingMode,
  REVIEW_MODE_LABELS,
  warnsNonHiraganaReading,
} from './reviewFlowHelpers';
import { buildDueItemKey, prioritizeResumeItem } from './dueQueueOrder';
import { findAnswerWarning } from './findAnswerWarning';
import { useAnswerWarning } from './useAnswerWarning';
import { useDuplicateReview } from './useDuplicateReview';
import { useEnterToShowAnswer } from './useEnterToShowAnswer';
import { useResumeParams } from './useResumeParams';
import { useReviewFocus, type ReviewPhase } from './useReviewFocus';
import {
  addKey,
  removeKey,
  removeKeysForCards,
  useWrongKeys,
} from './useWrongKeys';
import { LoadingScreen } from '../../ui/LoadingScreen';
import './ReviewSessionPage.css';

const INCORRECT_ADVANCE_DELAY_MS = 550;
// Session timer and wrong-answer storage are keyed by scope; the whole
// collection is reviewed together.
const SCOPE_KEY = 'all';
const BACK_TO = '/cards';

type JudgedAnswer = {
  cardId: string;
  modeId: string;
  typed: string;
  /** Was this item already in `wrongKeys` right before this judgement? */
  wasWrong: boolean;
  /** Was this judgement graded correct? Undo then also takes back the
   *  reviewed-count bump. */
  wasCorrect: boolean;
};

/** An incorrect judgement that pushed the row's lapses past the leech
 *  threshold. `wasWrong`/`key` are carried so the dismiss choice can share
 *  `advanceAfterIncorrect` with the plain wrong-answer path. */
type LeechPrompt = { item: DueItem; wasWrong: boolean; key: string };

export function ReviewSessionPage() {
  const navigate = useNavigate();
  useReviewSessionTimerVisibility(SCOPE_KEY);
  const { readResumeParams, forgetResumeParams, stripResumeParamsFromUrl } =
    useResumeParams();
  const { conflictResolutionVersion } = useSync();
  const [sessionQueue, setSessionQueue] = useState<DueItem[]>([]);
  const { wrongKeys, updateWrongKeys, replaceWrongKeys } =
    useWrongKeys(SCOPE_KEY);
  /** Blocks the session on `LeechModal` until the user picks
   *  edit/delete/dismiss. */
  const [leechPrompt, setLeechPrompt] = useState<LeechPrompt | null>(null);
  const [phase, setPhase] = useState<ReviewPhase>('prompt');
  const [typed, setTyped] = useState('');
  const { warningFlags, showWarning, clearWarning, clearWarningOnEdit } =
    useAnswerWarning();
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [snapshot, setSnapshot] = useState<JudgementSnapshot | null>(null);
  /** Prompt shown → "Show answer", for the FSRS latency heuristic. */
  const [promptToRevealMs, setPromptToRevealMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingIncorrectDelay, setPendingIncorrectDelay] = useState(false);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Typed answers per judgement, newest last, so "undo last judgement" can
   *  restore what was entered. In-session only, not persisted. */
  const judgedAnswersRef = useRef<JudgedAnswer[]>([]);
  const phaseRef = useRef<ReviewPhase>(phase);
  const conflictReloadPendingRef = useRef(false);
  /**
   * Set once `load()` finds at least one due item this mount. Tells "the
   * queue emptied because the user finished" (show ReviewSessionComplete)
   * apart from "nothing was due to begin with"; both look like `!current`.
   */
  const hadDueItemsRef = useRef(false);
  /** Stops a later `load()` in the same mount (e.g. a sync-conflict reload)
   *  from restarting the session timer. */
  const timerStartedRef = useRef(false);

  const current = sessionQueue[0];
  const focus = useReviewFocus(current, phase, pendingIncorrectDelay);
  const duplicates = useDuplicateReview(current, {
    // Checking duplicates is a detour, not thinking time: leaving the clock
    // running would charge the whole visit to prompt→reveal latency and
    // downgrade the FSRS grade. The list also shows the other cards'
    // Japanese, which for `vocab_type_word_from_clue` is this card's answer,
    // so drop the timing signal rather than subtracting the detour. `null`
    // grades a correct answer neutrally, as on resume.
    onOpen: () => setStartedAt(null),
    // The modal's focus trap hands focus back to the badge that opened it,
    // where Enter just re-opens the modal, or to nothing at all if
    // dismissing the last match unmounted that badge.
    onClose: focus.restoreFocus,
    onMerge: (mergedCard, removedCardIds) => {
      // The merged-in cards are gone, so their own items can't be reviewed
      // any more; this card's items show its merged content.
      setSessionQueue((q) =>
        q
          .filter((it) => !removedCardIds.has(it.card.id))
          .map((it) =>
            it.card.id === mergedCard.id ? { ...it, card: mergedCard } : it,
          ),
      );
      updateWrongKeys((prev) => removeKeysForCards(prev, removedCardIds));
    },
  });

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const load = useCallback(async () => {
    setLoading(true);
    const resume = readResumeParams();
    const q = prioritizeResumeItem(
      await getDueQueue(),
      resume.cardId,
      resume.modeId,
    );
    if (q.length > 0) {
      hadDueItemsRef.current = true;
      if (!timerStartedRef.current) {
        timerStartedRef.current = true;
        // Picks an in-progress session's timer back up across a refresh (or
        // the resume-from-card-edit remount). Only a new session (nothing
        // stored, because the last one was exited or completed) starts
        // fresh.
        if (!resumeReviewSessionTimerIfPresent(SCOPE_KEY)) {
          startReviewSessionTimer(SCOPE_KEY);
        }
      }
    }
    setSessionQueue(q);
    // Resuming mid-session picks the redo pile back up, narrowed to keys
    // still in the reloaded queue (a card edit can remove the mode that was
    // marked wrong). A fresh session always starts empty.
    const validKeys = new Set(q.map(buildDueItemKey));
    replaceWrongKeys(
      resume.cardId
        ? new Set([...readWrongKeys(SCOPE_KEY)].filter((k) => validKeys.has(k)))
        : new Set<string>(),
    );

    // Put back the phase and typed answer from before the user left, as long
    // as the same card and mode is still at the front of the queue (the edit
    // may have removed the mode that was being reviewed).
    const resumedItem = q[0];
    const canResume =
      resume.cardId != null &&
      resumedItem?.card.id === resume.cardId &&
      (resume.modeId == null || resumedItem.modeId === resume.modeId);
    forgetResumeParams();

    const restoredTyped = canResume ? (resume.typed ?? '') : '';
    setTyped(restoredTyped);
    clearWarning();
    setStartedAt(null);
    setPromptToRevealMs(null);
    setPendingIncorrectDelay(false);

    if (canResume && resume.phase === 'answer' && resumedItem) {
      const snap = await prepareJudgement(
        resumedItem.card.id,
        resumedItem.modeId,
      );
      setSnapshot(snap);
      setPhase(snap ? 'answer' : 'prompt');
      if (
        snap &&
        warnsNonHiraganaReading(
          resumedItem.card,
          resumedItem.modeId,
          restoredTyped,
        )
      ) {
        showWarning({ kind: 'reading' });
      }
    } else {
      setSnapshot(null);
      setPhase('prompt');
    }

    setLoading(false);
    if (resume.cardId != null) stripResumeParamsFromUrl();
  }, [
    readResumeParams,
    forgetResumeParams,
    stripResumeParamsFromUrl,
    replaceWrongKeys,
    clearWarning,
    showWarning,
  ]);

  useEffect(() => {
    // A sync that resolves a conflict can overwrite the card or scheduling
    // row this session holds, so reload. Not while the user is looking at
    // the revealed answer deciding correct/incorrect, though: that waits
    // until they're back on a prompt.
    if (phaseRef.current === 'answer') {
      conflictReloadPendingRef.current = true;
      return;
    }
    load();
  }, [load, conflictResolutionVersion]);

  useEffect(() => {
    if (phase === 'prompt' && conflictReloadPendingRef.current) {
      conflictReloadPendingRef.current = false;
      load();
    }
  }, [phase, load]);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    };
  }, []);

  // Nothing due and nothing was due this mount either: a direct visit to a
  // review URL with an empty queue (including a refresh on the completion
  // screen), not a session emptying out. There's no completion screen for
  // that, so go back instead of rendering a dead end.
  useEffect(() => {
    if (!loading && !current && !hadDueItemsRef.current) {
      navigate(BACK_TO, { replace: true });
    }
  }, [loading, current, navigate]);

  useEffect(() => {
    if (current && phase === 'prompt' && !pendingIncorrectDelay) {
      setStartedAt(performance.now());
    }
  }, [current, phase, pendingIncorrectDelay]);

  const wrongCount = useMemo(
    () =>
      sessionQueue.filter((item) => wrongKeys.has(buildDueItemKey(item)))
        .length,
    [sessionQueue, wrongKeys],
  );

  const handleTypedChange = useCallback(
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

  function resetPrompt() {
    setTyped('');
    clearWarning();
    setStartedAt(null);
    setSnapshot(null);
    setPromptToRevealMs(null);
    setPhase('prompt');
  }

  async function tryShowAnswer() {
    if (!current) return;
    let finalTyped = typed;
    if (isReadingTypingMode(current.modeId) && typed) {
      finalTyped = finalizeReadingAnswer(typed);
      if (finalTyped !== typed) setTyped(finalTyped);
    }
    const warning = findAnswerWarning(current.card, current.modeId, finalTyped);
    showWarning(warning);
    if (warning) return;
    const elapsed =
      startedAt != null ? Math.round(performance.now() - startedAt) : null;
    const snap = await prepareJudgement(current.card.id, current.modeId);
    setPromptToRevealMs(elapsed);
    setSnapshot(snap);
    setPhase('answer');
  }

  // The duplicate modal is the one overlay that can open during the prompt
  // phase. Its focus trap doesn't stop a window listener from swallowing
  // Enter on a non-focusable part of it and revealing the answer behind.
  useEnterToShowAnswer(
    phase === 'prompt' &&
      Boolean(current) &&
      !pendingIncorrectDelay &&
      !loading &&
      !duplicates.isOpen,
    () => void tryShowAnswer(),
  );

  /** Requeues an incorrectly-judged item for a later retry this session.
   *  Shared by the plain wrong-answer path and the leech modal's 除外 choice,
   *  which defers it until the user has decided. */
  function advanceAfterIncorrect(
    item: DueItem,
    wasWrong: boolean,
    key: string,
  ) {
    if (sessionQueue.length === 0) return;
    const rest = sessionQueue.slice(1);
    setSessionQueue(requeueAfterIncorrect(rest, item));
    if (!wasWrong) updateWrongKeys((prev) => addKey(prev, key));
    resetPrompt();

    if (rest.length === 0) return;
    setPendingIncorrectDelay(true);
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = setTimeout(() => {
      advanceTimerRef.current = null;
      setPendingIncorrectDelay(false);
    }, INCORRECT_ADVANCE_DELAY_MS);
  }

  async function onJudge(correct: boolean) {
    if (!current || pendingIncorrectDelay) return;
    const item = current;
    const key = buildDueItemKey(item);
    const wasWrong = wrongKeys.has(key);
    judgedAnswersRef.current.push({
      cardId: item.card.id,
      modeId: item.modeId,
      typed,
      wasWrong,
      wasCorrect: correct,
    });
    const { becameLeech } = await commitJudgement(
      item.card.id,
      item.modeId,
      promptToRevealMs,
      correct,
      snapshot,
    );

    if (correct) {
      setSessionQueue((q) => q.slice(1));
      incrementReviewedCount(SCOPE_KEY);
      if (wasWrong) updateWrongKeys((prev) => removeKey(prev, key));
      resetPrompt();
      return;
    }
    if (becameLeech) {
      setLeechPrompt({ item, wasWrong, key });
      return;
    }
    advanceAfterIncorrect(item, wasWrong, key);
  }

  function onLeechEdit() {
    if (!leechPrompt) return;
    const { item } = leechPrompt;
    setLeechPrompt(null);
    navigate(
      `/decks/${item.card.deckId}/cards/${encodeURIComponent(item.card.id)}?returnTo=${encodeURIComponent('/review')}`,
    );
  }

  async function onLeechDelete() {
    if (!leechPrompt) return;
    const { item } = leechPrompt;
    setLeechPrompt(null);
    await deleteCard(item.card.id);
    setSessionQueue((q) => q.filter((it) => it.card.id !== item.card.id));
    updateWrongKeys((prev) =>
      removeKeysForCards(prev, new Set([item.card.id])),
    );
    resetPrompt();
  }

  async function onLeechDismiss() {
    if (!leechPrompt) return;
    const { item, wasWrong, key } = leechPrompt;
    setLeechPrompt(null);
    await markLeech(item.card.id, item.modeId);
    advanceAfterIncorrect({ ...item, isLeech: true }, wasWrong, key);
  }

  async function onClearLeech() {
    if (!current) return;
    const { card, modeId } = current;
    await clearLeech(card.id, modeId);
    setSessionQueue((q) =>
      q.map((it) =>
        it.card.id === card.id && it.modeId === modeId
          ? { ...it, isLeech: false }
          : it,
      ),
    );
  }

  async function onUndoAnswer() {
    if (snapshot) await restoreSchedulingSnapshot(snapshot);
    setPhase('prompt');
    setSnapshot(null);
    setPromptToRevealMs(null);
    clearWarning();
  }

  async function onUndoJudgement() {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setPendingIncorrectDelay(false);

    const undone = await undoLastJudgement();
    if (!undone) return;

    // Must land exactly at the front: the state set below is for `undone`
    // and treats it as `current` (sessionQueue[0]).
    setSessionQueue((q) => [
      undone,
      ...q.filter(
        (item) =>
          item.card.id !== undone.card.id || item.modeId !== undone.modeId,
      ),
    ]);

    const snap = await prepareJudgement(undone.card.id, undone.modeId);
    const lastAnswer = judgedAnswersRef.current.pop();
    const matchesUndone =
      lastAnswer != null &&
      lastAnswer.cardId === undone.card.id &&
      lastAnswer.modeId === undone.modeId;
    setTyped(matchesUndone ? lastAnswer.typed : '');
    if (matchesUndone) {
      if (lastAnswer.wasCorrect) decrementReviewedCount(SCOPE_KEY);
      const key = buildDueItemKey(undone);
      updateWrongKeys((prev) => {
        if (lastAnswer.wasWrong === prev.has(key)) return prev;
        return lastAnswer.wasWrong ? addKey(prev, key) : removeKey(prev, key);
      });
    }
    clearWarning();
    if (!snap) {
      setSnapshot(null);
      setPhase('prompt');
      return;
    }
    setSnapshot(snap);
    setPhase('answer');
    // No prompt→reveal pass yet: null grades a correct answer neutrally.
    setPromptToRevealMs(null);
    setStartedAt(null);
  }

  if (loading) return <LoadingScreen />;

  if (!current) {
    if (hadDueItemsRef.current) {
      return (
        <ReviewSessionComplete
          backTo={BACK_TO}
          scopeKey={SCOPE_KEY}
          onUndoLastJudgement={() => void onUndoJudgement()}
        />
      );
    }
    // The redirect effect above is about to navigate away.
    return null;
  }

  const reviewReturnParams = new URLSearchParams({
    resumeCardId: current.card.id,
    resumeModeId: current.modeId,
    resumePhase: phase,
    resumeTyped: typed,
  });

  return (
    <div className="page review">
      <ReviewSessionHeader
        card={current.card}
        isLeech={Boolean(current.isLeech)}
        remainingCount={sessionQueue.length - wrongCount}
        wrongCount={wrongCount}
        duplicateCount={duplicates.matches.length}
        editReturnTo={`/review?${reviewReturnParams}`}
        onLeave={() => clearReviewSessionTimer(SCOPE_KEY)}
        onClearLeech={() => void onClearLeech()}
        onShowDuplicates={duplicates.open}
        onUndoJudgement={() => void onUndoJudgement()}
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
            onTypedChange={handleTypedChange}
            warningFlags={warningFlags}
            onShowAnswer={() => void tryShowAnswer()}
            showAnswerButtonRef={focus.showAnswerButtonRef}
            promptFocusToken={focus.promptFocusToken}
            promptRefocusToken={focus.promptRefocusToken}
            answerRefocusToken={focus.answerRefocusToken}
            onJudge={(correct) => void onJudge(correct)}
            onUndoAnswer={() => void onUndoAnswer()}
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

      {leechPrompt && (
        <LeechModal
          onEdit={onLeechEdit}
          onDelete={() => void onLeechDelete()}
          onDismiss={() => void onLeechDismiss()}
        />
      )}
    </div>
  );
}
