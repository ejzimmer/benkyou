import { useState } from 'react';

/** Keys (`buildDueItemKey`) of queue items judged incorrect at least once
 * this session and waiting on a correct retry. */
export function useWrongKeys() {
  const [wrongKeys, setWrongKeys] = useState<Set<string>>(new Set());
  return { wrongKeys, updateWrongKeys: setWrongKeys };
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
