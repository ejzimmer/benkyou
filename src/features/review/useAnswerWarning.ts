import { useCallback, useMemo, useState } from 'react';
import type { AnswerWarning } from './findAnswerWarning';

/** The warning props `ReviewSessionPromptBody` takes. */
export type AnswerWarningFlags = {
  readingWarn: boolean;
  kanjiWarn: boolean;
  latinWarn: boolean;
  nWarn: boolean;
  confusedMatch: string | null;
};

export function useAnswerWarning() {
  const [warning, setWarning] = useState<AnswerWarning | null>(null);

  const flags = useMemo<AnswerWarningFlags>(
    () => ({
      readingWarn: warning?.kind === 'reading',
      kanjiWarn: warning?.kind === 'kanji',
      latinWarn: warning?.kind === 'latin',
      nWarn: warning?.kind === 'doubledN',
      confusedMatch: warning?.kind === 'confused' ? warning.word : null,
    }),
    [warning],
  );

  const clearWarning = useCallback(() => setWarning(null), []);

  /** Editing the answer clears the warnings about what was typed, except the
   *  doubled-n one, which stays up until the next submit re-checks it. */
  const clearWarningOnEdit = useCallback(
    () =>
      setWarning((current) => (current?.kind === 'doubledN' ? current : null)),
    [],
  );

  return {
    warningFlags: flags,
    showWarning: setWarning,
    clearWarning,
    clearWarningOnEdit,
  };
}
