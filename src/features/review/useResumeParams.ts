import { useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

export type ResumeParams = {
  cardId: string | null;
  modeId: string | null;
  phase: string | null;
  typed: string | null;
};

const NO_RESUME: ResumeParams = {
  cardId: null,
  modeId: null,
  phase: null,
  typed: null,
};

const RESUME_PARAM_NAMES = [
  'resumeCardId',
  'resumeModeId',
  'resumePhase',
  'resumeTyped',
];

/**
 * The resume state (card, mode, phase and typed answer) the review URL
 * carries when the user comes back from editing a card. Captured once per
 * mount so loading the queue doesn't depend on live `searchParams`: the
 * params are stripped from the URL right after use, and that strip must not
 * itself trigger a second, destructive load.
 */
export function useResumeParams() {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramsRef = useRef<ResumeParams>({
    cardId: searchParams.get('resumeCardId'),
    modeId: searchParams.get('resumeModeId'),
    phase: searchParams.get('resumePhase'),
    typed: searchParams.get('resumeTyped'),
  });
  // `setSearchParams`'s identity can change when `searchParams` does (the
  // strip below changes it). Reading it through a ref keeps the callbacks
  // stable, so stripping doesn't retrigger the load effect.
  const setSearchParamsRef = useRef(setSearchParams);
  useEffect(() => {
    setSearchParamsRef.current = setSearchParams;
  });

  const readResumeParams = useCallback(() => paramsRef.current, []);

  /** Consumed (or deemed inapplicable): a later load within this mount, such
   *  as a mid-session sync-conflict reload, mustn't replay it. */
  const forgetResumeParams = useCallback(() => {
    paramsRef.current = NO_RESUME;
  }, []);

  /** A browser refresh is a fresh mount that would read the same params
   *  straight out of the address bar and replay this now-stale resume state
   *  onto whatever card happens to be due then. */
  const stripResumeParamsFromUrl = useCallback(() => {
    setSearchParamsRef.current(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const name of RESUME_PARAM_NAMES) next.delete(name);
        return next;
      },
      { replace: true },
    );
  }, []);

  return { readResumeParams, forgetResumeParams, stripResumeParamsFromUrl };
}
