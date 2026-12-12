import { useLiveQuery } from 'dexie-react-hooks';
import type { WritingEntry } from '../../domain/writing';
import { loadWritingEntry } from '../../services/writing';

type WritingEntryLoad =
  { isLoaded: false } | { isLoaded: true; entry: WritingEntry | undefined };

export function useWritingEntry(date: Temporal.PlainDate): WritingEntryLoad {
  const loaded = useLiveQuery(
    async () => ({ date, entry: await loadWritingEntry(date) }),
    [date.toString()],
  );
  // A live query keeps answering with the previous day's result until the
  // new day's read finishes.
  return loaded?.date.equals(date)
    ? { isLoaded: true, entry: loaded.entry }
    : { isLoaded: false };
}
