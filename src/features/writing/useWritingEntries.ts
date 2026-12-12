import { useLiveQuery } from 'dexie-react-hooks';
import type { WritingEntry } from '../../domain/writing';
import { loadWritingEntries } from '../../services/writing';

const NO_ENTRIES = new Map<string, WritingEntry>();

/** The entries from `firstDate` to `lastDate`, keyed by their date as
 *  `YYYY-MM-DD`. Empty until they've loaded. */
export function useWritingEntries(
  firstDate: Temporal.PlainDate,
  lastDate: Temporal.PlainDate,
): Map<string, WritingEntry> {
  const entries = useLiveQuery(async () => {
    const loaded = await loadWritingEntries(firstDate, lastDate);
    return new Map(loaded.map((entry) => [entry.date.toString(), entry]));
  }, [firstDate.toString(), lastDate.toString()]);
  return entries ?? NO_ENTRIES;
}
