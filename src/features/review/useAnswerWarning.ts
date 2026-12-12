import { useCallback, useState } from 'react';
import type { AnswerWarning } from './findAnswerWarning';

export function useAnswerWarning() {
  const [warning, setWarning] = useState<AnswerWarning | null>(null);

  const clearWarning = useCallback(() => setWarning(null), []);

  /** Editing the answer clears the warnings about what was typed, except the
   *  doubled-n one, which stays up until the next submit re-checks it. */
  const clearWarningOnEdit = useCallback(
    () =>
      setWarning((current) => (current?.kind === 'doubledN' ? current : null)),
    [],
  );

  return {
    warning,
    showWarning: setWarning,
    clearWarning,
    clearWarningOnEdit,
  };
}
