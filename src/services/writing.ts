import {
  moveCorrectionsWithEdit,
  type WritingCorrection,
  type WritingEntry,
} from '../domain/writing';
import { updateWritingEntryForSync } from '../lib/cardSync/localWrites';
import { db, type WritingEntryRow } from '../lib/db/schema';

function convertRowToWritingEntry(row: WritingEntryRow): WritingEntry {
  return {
    date: Temporal.PlainDate.from(row.date),
    text: row.text,
    secondsWritten: row.secondsWritten,
    ...(row.continuedFrom && {
      continuedFrom: Temporal.PlainDate.from(row.continuedFrom),
    }),
    corrections: row.corrections ?? [],
  };
}

export async function loadWritingEntry(
  date: Temporal.PlainDate,
): Promise<WritingEntry | undefined> {
  const row = await db.writingEntries.get(date.toString());
  return row && convertRowToWritingEntry(row);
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

/** The days a piece of writing was worked on, oldest first, ending with the
 *  entry for `date`: each day it was continued from, back to where it began. */
export async function loadWritingPiece(
  date: Temporal.PlainDate,
): Promise<WritingEntry[]> {
  const piece: WritingEntry[] = [];
  let entry = await loadWritingEntry(date);
  while (entry) {
    piece.unshift(entry);
    const { continuedFrom } = entry;
    if (!continuedFrom) break;
    if (Temporal.PlainDate.compare(continuedFrom, entry.date) >= 0) break;
    entry = await loadWritingEntry(continuedFrom);
  }
  return piece;
}

export async function saveWritingText(
  date: Temporal.PlainDate,
  text: string,
): Promise<void> {
  await updateWritingEntryForSync(date.toString(), (existing) => ({
    ...existing,
    date: date.toString(),
    text,
    secondsWritten: existing?.secondsWritten ?? 0,
    ...(existing?.corrections && {
      corrections: moveCorrectionsWithEdit(
        existing.corrections,
        existing.text,
        text,
      ),
    }),
    updatedAt: Temporal.Now.instant().epochMilliseconds,
  }));
}

export async function addWritingSeconds(
  date: Temporal.PlainDate,
  seconds: number,
): Promise<void> {
  await updateWritingEntryForSync(date.toString(), (existing) => ({
    ...existing,
    date: date.toString(),
    text: existing?.text ?? '',
    secondsWritten: (existing?.secondsWritten ?? 0) + seconds,
    updatedAt: Temporal.Now.instant().epochMilliseconds,
  }));
}

/** Replaces the writing on `date` with a copy of the piece written on
 *  `earlierDate`, keeping the time already written on `date`. Whether there
 *  was an earlier piece to copy. */
export async function continueWritingFrom(
  date: Temporal.PlainDate,
  earlierDate: Temporal.PlainDate,
): Promise<boolean> {
  const earlier = await loadWritingEntry(earlierDate);
  if (!earlier || Temporal.PlainDate.compare(earlierDate, date) >= 0) {
    return false;
  }
  await updateWritingEntryForSync(date.toString(), (existing) => ({
    date: date.toString(),
    text: earlier.text,
    secondsWritten: existing?.secondsWritten ?? 0,
    continuedFrom: earlierDate.toString(),
    updatedAt: Temporal.Now.instant().epochMilliseconds,
  }));
  return true;
}

async function updateWritingCorrections(
  date: Temporal.PlainDate,
  updateCorrections: (corrections: WritingCorrection[]) => WritingCorrection[],
): Promise<void> {
  await updateWritingEntryForSync(date.toString(), (existing) => ({
    ...existing,
    date: date.toString(),
    text: existing?.text ?? '',
    secondsWritten: existing?.secondsWritten ?? 0,
    corrections: updateCorrections(existing?.corrections ?? []),
    updatedAt: Temporal.Now.instant().epochMilliseconds,
  }));
}

/** Adds a correction to `date`'s writing, replacing any it overlaps. */
export async function addWritingCorrection(
  date: Temporal.PlainDate,
  correction: Omit<WritingCorrection, 'id'>,
): Promise<void> {
  await updateWritingCorrections(date, (corrections) => [
    ...corrections.filter(
      (existing) =>
        existing.end <= correction.start || existing.start >= correction.end,
    ),
    { ...correction, id: crypto.randomUUID() },
  ]);
}

export async function changeWritingCorrectionTag(
  date: Temporal.PlainDate,
  correctionId: string,
  tag: string,
): Promise<void> {
  await updateWritingCorrections(date, (corrections) =>
    corrections.map((correction) => {
      if (correction.id !== correctionId) return correction;
      const { tag: _oldTag, ...untagged } = correction;
      return tag ? { ...untagged, tag } : untagged;
    }),
  );
}

export async function deleteWritingCorrection(
  date: Temporal.PlainDate,
  correctionId: string,
): Promise<void> {
  await updateWritingCorrections(date, (corrections) =>
    corrections.filter((correction) => correction.id !== correctionId),
  );
}

export type DatedWritingCorrection = {
  date: Temporal.PlainDate;
  correction: WritingCorrection;
};

/** Every correction on every day, newest day first. */
export async function loadAllWritingCorrections(): Promise<
  DatedWritingCorrection[]
> {
  const rows = await db.writingEntries.reverse().toArray();
  return rows.flatMap((row) =>
    (row.corrections ?? []).map((correction) => ({
      date: Temporal.PlainDate.from(row.date),
      correction,
    })),
  );
}
