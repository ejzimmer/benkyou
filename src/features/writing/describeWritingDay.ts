import type { WritingEntry } from '../../domain/writing';
import { formatWritingDate } from './formatWritingDate';

export function countMinutesWritten(entry: WritingEntry): number {
  return Math.round(entry.secondsWritten / 60);
}

export function describeWritingDay(
  date: Temporal.PlainDate,
  entry: WritingEntry | undefined,
): string {
  if (!entry) return formatWritingDate(date);
  return `${formatWritingDate(date)} · ${countMinutesWritten(entry)} min`;
}
