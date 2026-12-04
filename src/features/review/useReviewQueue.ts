import { useCallback, useMemo, useRef, useState } from 'react';
import { getDueQueue, type DueItem } from '../../services/review';
import {
  resumeReviewSessionTimerIfPresent,
  startReviewSessionTimer,
} from './reviewSessionTimer';
import { readWrongKeys } from './reviewWrongKeys';
import { buildDueItemKey, prioritizeResumeItem } from './dueQueueOrder';
import { useResumeParams } from './useResumeParams';
import { useWrongKeys } from './useWrongKeys';

/** What the user had on screen for the front card before leaving the
 *  session, put back once the queue has loaded. */
export type ResumedAnswer = {
  item: DueItem;
  phase: string | null;
  typed: string;
};

/** The cards still to review this session, and the redo pile of ones
 *  answered wrong at least once. */
export function useReviewQueue(scopeKey: string) {
  const { readResumeParams, forgetResumeParams, stripResumeParamsFromUrl } =
    useResumeParams();
  const [sessionQueue, setSessionQueue] = useState<DueItem[]>([]);
  const { wrongKeys, updateWrongKeys, replaceWrongKeys } =
    useWrongKeys(scopeKey);
  /**
   * Set once a load finds at least one due item this mount. Tells "the queue
   * emptied because the user finished" (show ReviewSessionComplete) apart
   * from "nothing was due to begin with"; both look like an empty queue.
   */
  const hadDueItemsRef = useRef(false);
  /** Stops a later load in the same mount (e.g. a sync-conflict reload)
   *  from restarting the session timer. */
  const timerStartedRef = useRef(false);

  /** Loads the due queue. Returns the answer to restore when coming back
   *  from editing the card that's now at the front, if there is one. */
  const loadQueue = useCallback(async (): Promise<ResumedAnswer | null> => {
    const resume = readResumeParams();
    const queue = prioritizeResumeItem(
      await getDueQueue(),
      resume.cardId,
      resume.modeId,
    );
    if (queue.length > 0) {
      hadDueItemsRef.current = true;
      if (!timerStartedRef.current) {
        timerStartedRef.current = true;
        // Picks an in-progress session's timer back up across a refresh (or
        // the resume-from-card-edit remount). Only a new session (nothing
        // stored, because the last one was exited or completed) starts
        // fresh.
        if (!resumeReviewSessionTimerIfPresent(scopeKey)) {
          startReviewSessionTimer(scopeKey);
        }
      }
    }
    setSessionQueue(queue);
    // Resuming mid-session picks the redo pile back up, narrowed to keys
    // still in the reloaded queue (a card edit can remove the mode that was
    // marked wrong). A fresh session always starts empty.
    const validKeys = new Set(queue.map(buildDueItemKey));
    replaceWrongKeys(
      resume.cardId
        ? new Set([...readWrongKeys(scopeKey)].filter((k) => validKeys.has(k)))
        : new Set<string>(),
    );
    forgetResumeParams();
    if (resume.cardId != null) stripResumeParamsFromUrl();

    // The answer only comes back if the same card and mode is still at the
    // front of the queue (the edit may have removed the mode being reviewed).
    const front = queue[0];
    const canResume =
      resume.cardId != null &&
      front?.card.id === resume.cardId &&
      (resume.modeId == null || front.modeId === resume.modeId);
    return canResume
      ? { item: front, phase: resume.phase, typed: resume.typed ?? '' }
      : null;
  }, [
    scopeKey,
    readResumeParams,
    forgetResumeParams,
    stripResumeParamsFromUrl,
    replaceWrongKeys,
  ]);

  const wrongCount = useMemo(
    () =>
      sessionQueue.filter((item) => wrongKeys.has(buildDueItemKey(item)))
        .length,
    [sessionQueue, wrongKeys],
  );

  return {
    sessionQueue,
    setSessionQueue,
    wrongKeys,
    updateWrongKeys,
    wrongCount,
    hadDueItems: hadDueItemsRef.current,
    loadQueue,
  };
}
