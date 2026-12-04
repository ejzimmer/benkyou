import { useCallback, useState } from 'react';
import { writeWrongKeys } from './reviewWrongKeys';

/**
 * Keys (`buildDueItemKey`) of queue items judged incorrect at least once this
 * session and waiting on a correct retry. Every change is mirrored to
 * sessionStorage (`reviewWrongKeys.ts`) in the same step, so the redo pile
 * survives the remount when the user edits a card mid-session and can't
 * drift out of sync with what's stored.
 */
export function useWrongKeys(scopeKey: string) {
  const [wrongKeys, setWrongKeys] = useState<Set<string>>(new Set());

  const updateWrongKeys = useCallback(
    (updater: (prev: Set<string>) => Set<string>) => {
      setWrongKeys((prev) => {
        const next = updater(prev);
        writeWrongKeys(scopeKey, next);
        return next;
      });
    },
    [scopeKey],
  );

  const replaceWrongKeys = useCallback(
    (keys: Set<string>) => {
      setWrongKeys(keys);
      writeWrongKeys(scopeKey, keys);
    },
    [scopeKey],
  );

  return { wrongKeys, updateWrongKeys, replaceWrongKeys };
}

export function addKey(keys: Set<string>, key: string): Set<string> {
  return new Set(keys).add(key);
}

export function removeKey(keys: Set<string>, key: string): Set<string> {
  const next = new Set(keys);
  next.delete(key);
  return next;
}

export function removeKeysForCards(
  keys: Set<string>,
  cardIds: Set<string>,
): Set<string> {
  const next = new Set(keys);
  for (const key of next) {
    if (cardIds.has(key.slice(0, key.lastIndexOf(':')))) next.delete(key);
  }
  return next;
}
