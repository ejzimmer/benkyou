import { useLiveQuery } from 'dexie-react-hooks';
import type { WritingEntry } from '../../domain/writing';
import { loadWritingPiece } from '../../services/writing';

const NO_DAYS: WritingEntry[] = [];

/** The days the piece written on `date` was worked on, oldest first. Empty
 *  until they've loaded. */
export function useWritingPiece(date: Temporal.PlainDate): WritingEntry[] {
  const piece = useLiveQuery(() => loadWritingPiece(date), [date.toString()]);
  return piece ?? NO_DAYS;
}
