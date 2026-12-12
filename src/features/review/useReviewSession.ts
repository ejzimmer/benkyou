import { useEffect, useRef, useState } from 'react';
import {
  commitJudgement,
  requeueAfterIncorrect,
  undoLastJudgement,
  type DueItem,
} from '../../services/review';
import { clearLeech, deleteCard, markLeech } from '../../services/cards';
import {
  decrementReviewedCount,
  incrementReviewedCount,
} from './reviewSessionTimer';
import { buildDueItemKey } from './dueQueueOrder';
import { useReviewAnswer } from './useReviewAnswer';
import { useReviewQueue } from './useReviewQueue';
import { addKey, removeKey, removeKeysForCards } from './useWrongKeys';

const INCORRECT_ADVANCE_DELAY_MS = 550;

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
 *  threshold. `wasWrong`/`key` are carried so dismissing it can share
 *  `advanceAfterIncorrect` with the plain wrong-answer path. */
export type LeechJudgement = { item: DueItem; wasWrong: boolean; key: string };

/**
 * A review session: the queue, the answer to the card at its front, and
 * judging, requeueing and undoing those answers.
 */
export function useReviewSession(scopeKey: string) {
  const queue = useReviewQueue(scopeKey);
  const { sessionQueue, setSessionQueue, updateWrongKeys, loadQueue } = queue;
  const current = sessionQueue[0];
  const [loading, setLoading] = useState(true);
  const [pendingIncorrectDelay, setPendingIncorrectDelay] = useState(false);
  const answer = useReviewAnswer(current, pendingIncorrectDelay);
  const { phase, showPrompt, showRestoredAnswer } = answer;
  /** Blocks the session on `LeechModal` until the user decides. */
  const [leechJudgement, setLeechJudgement] = useState<LeechJudgement | null>(
    null,
  );
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Typed answers per judgement, newest last, so "undo last judgement" can
   *  restore what was entered. In-session only, not persisted. */
  const judgedAnswersRef = useRef<JudgedAnswer[]>([]);
  /** Set while a judgement, a leech choice or an undo is in progress, until
   *  its result is on screen. A second click on 正解 or 不正解 before then
   *  would grade the card again and drop the next card unseen. */
  const busyRef = useRef(false);
  const currentKey = current ? buildDueItemKey(current) : null;
  useEffect(() => {
    busyRef.current = false;
  }, [currentKey, phase, leechJudgement]);

  function claimBusy(): boolean {
    if (busyRef.current) return false;
    busyRef.current = true;
    return true;
  }

  useEffect(() => {
    void loadQueue().then(() => setLoading(false));
  }, [loadQueue]);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    };
  }, []);

  function cancelIncorrectDelay() {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setPendingIncorrectDelay(false);
  }

  /** Requeues an incorrectly-judged item for a later retry this session,
   *  pausing briefly before the next card. */
  function advanceAfterIncorrect({ item, wasWrong, key }: LeechJudgement) {
    const rest = sessionQueue.filter(
      (queued) => buildDueItemKey(queued) !== key,
    );
    setSessionQueue(requeueAfterIncorrect(rest, item));
    if (!wasWrong) updateWrongKeys((prev) => addKey(prev, key));
    showPrompt();

    if (rest.length === 0) return;
    cancelIncorrectDelay();
    setPendingIncorrectDelay(true);
    advanceTimerRef.current = setTimeout(() => {
      advanceTimerRef.current = null;
      setPendingIncorrectDelay(false);
    }, INCORRECT_ADVANCE_DELAY_MS);
  }

  async function judge(correct: boolean) {
    if (!current || pendingIncorrectDelay || !claimBusy()) return;
    const item = current;
    const key = buildDueItemKey(item);
    const wasWrong = queue.wrongKeys.has(key);
    let becameLeech: boolean;
    try {
      ({ becameLeech } = await commitJudgement(
        item.card.id,
        item.modeId,
        answer.promptToRevealMs,
        correct,
      ));
    } catch (error) {
      busyRef.current = false;
      throw error;
    }
    judgedAnswersRef.current.push({
      cardId: item.card.id,
      modeId: item.modeId,
      typed: answer.typed,
      wasWrong,
      wasCorrect: correct,
    });
    if (correct) {
      setSessionQueue((q) =>
        q.filter((queued) => buildDueItemKey(queued) !== key),
      );
      incrementReviewedCount(scopeKey);
      if (wasWrong) updateWrongKeys((prev) => removeKey(prev, key));
      showPrompt();
    } else if (becameLeech) {
      setLeechJudgement({ item, wasWrong, key });
    } else {
      advanceAfterIncorrect({ item, wasWrong, key });
    }
  }

  /** Keeps reviewing a new leech, marked as one, after the leech modal. */
  async function keepLeech() {
    if (!leechJudgement || !claimBusy()) return;
    const { item } = leechJudgement;
    setLeechJudgement(null);
    await markLeech(item.card.id, item.modeId);
    advanceAfterIncorrect({
      ...leechJudgement,
      item: { ...item, isLeech: true },
    });
  }

  /** Moves on from a new leech the user edited instead of keeping or
   *  deleting it, without marking it a leech. */
  function continueAfterLeechEdit() {
    if (!leechJudgement) return;
    setLeechJudgement(null);
    advanceAfterIncorrect(leechJudgement);
  }

  async function deleteLeechCard() {
    if (!leechJudgement || !claimBusy()) return;
    const cardId = leechJudgement.item.card.id;
    setLeechJudgement(null);
    await deleteCard(cardId);
    setSessionQueue((q) => q.filter((it) => it.card.id !== cardId));
    updateWrongKeys((prev) => removeKeysForCards(prev, new Set([cardId])));
    showPrompt();
  }

  async function clearCurrentLeech() {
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

  async function undoJudgement() {
    if (!claimBusy()) return;
    try {
      await restoreUndoneJudgement();
    } finally {
      busyRef.current = false;
    }
  }

  async function restoreUndoneJudgement() {
    cancelIncorrectDelay();
    const undone = await undoLastJudgement();
    if (!undone) return;

    // Must land exactly at the front: the answer restored below is for
    // `undone` and treats it as `current` (sessionQueue[0]).
    setSessionQueue((q) => [
      undone,
      ...q.filter(
        (item) =>
          item.card.id !== undone.card.id || item.modeId !== undone.modeId,
      ),
    ]);

    const lastAnswer = judgedAnswersRef.current.pop();
    const matchesUndone =
      lastAnswer != null &&
      lastAnswer.cardId === undone.card.id &&
      lastAnswer.modeId === undone.modeId;
    if (matchesUndone) {
      if (lastAnswer.wasCorrect) decrementReviewedCount(scopeKey);
      const key = buildDueItemKey(undone);
      updateWrongKeys((prev) => {
        if (lastAnswer.wasWrong === prev.has(key)) return prev;
        return lastAnswer.wasWrong ? addKey(prev, key) : removeKey(prev, key);
      });
    }
    const restoredTyped = matchesUndone ? lastAnswer.typed : '';
    showRestoredAnswer(undone, restoredTyped);
  }

  return {
    ...queue,
    ...answer,
    current,
    loading,
    pendingIncorrectDelay,
    leechJudgement,
    continueAfterLeechEdit,
    judge,
    keepLeech,
    deleteLeechCard,
    clearCurrentLeech,
    undoJudgement,
  };
}
