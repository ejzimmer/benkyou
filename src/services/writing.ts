import type { WritingEntry } from '../domain/writing';
import { db, type WritingEntryRow } from '../lib/db/schema';

function convertRowToWritingEntry(row: WritingEntryRow): WritingEntry {
  return {
    date: Temporal.PlainDate.from(row.date),
    text: row.text,
    secondsWritten: row.secondsWritten,
  };
}

export async function loadWritingEntry(
  date: Temporal.PlainDate,
): Promise<WritingEntry | undefined> {
  const row = await db.writingEntries.get(date.toString());
  return row && convertRowToWritingEntry(row);
}

export async function saveWritingText(
  date: Temporal.PlainDate,
  text: string,
): Promise<void> {
  const key = date.toString();
  await db.transaction('rw', db.writingEntries, async () => {
    const existing = await db.writingEntries.get(key);
    await db.writingEntries.put({
      date: key,
      text,
      secondsWritten: existing?.secondsWritten ?? 0,
      updatedAt: Temporal.Now.instant().epochMilliseconds,
    });
  });
}

export async function addWritingSeconds(
  date: Temporal.PlainDate,
  seconds: number,
): Promise<void> {
  const key = date.toString();
  await db.transaction('rw', db.writingEntries, async () => {
    const existing = await db.writingEntries.get(key);
    await db.writingEntries.put({
      date: key,
      text: existing?.text ?? '',
      secondsWritten: (existing?.secondsWritten ?? 0) + seconds,
      updatedAt: Temporal.Now.instant().epochMilliseconds,
    });
  });
}

/** Every entry from `firstDate` to `lastDate`, both included, oldest first. */
export async function loadWritingEntries(
  firstDate: Temporal.PlainDate,
  lastDate: Temporal.PlainDate,
): Promise<WritingEntry[]> {
  const rows = await db.writingEntries
    .where('date')
    .between(firstDate.toString(), lastDate.toString(), true, true)
    .toArray();
  return rows.map(convertRowToWritingEntry);
}
