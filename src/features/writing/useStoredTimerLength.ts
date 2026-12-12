import { useState } from 'react';
import type { WritingTimerLength } from './useWritingTimer';

const STORAGE_KEY = 'benkyou.writingTimerMinutes';
const UNLIMITED = 'unlimited';
const DEFAULT_MINUTES = 15;

function readStoredTimerLength(): WritingTimerLength {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === UNLIMITED) return null;
  const minutes = Number(stored);
  return Temporal.Duration.from({
    minutes:
      Number.isInteger(minutes) && minutes > 0 ? minutes : DEFAULT_MINUTES,
  });
}

/** The timer length chosen last time on this device. */
export function useStoredTimerLength() {
  const [length, setLength] = useState(readStoredTimerLength);

  function storeTimerLength(newLength: WritingTimerLength) {
    localStorage.setItem(
      STORAGE_KEY,
      newLength === null ? UNLIMITED : String(newLength.total('minutes')),
    );
    setLength(newLength);
  }

  return [length, storeTimerLength] as const;
}
