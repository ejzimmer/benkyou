export type WritingEntry = {
  date: Temporal.PlainDate;
  text: string;
  secondsWritten: number;
  continuedFrom?: Temporal.PlainDate;
};

export function isDayWritten(entry: WritingEntry | undefined): boolean {
  return entry !== undefined && entry.text.trim() !== '';
}

export type StampShade = 1 | 2 | 3 | 4;

/** How deep a written day's stamp is, from the minutes spent writing. */
export function findStampShade(entry: WritingEntry): StampShade {
  const minutes = entry.secondsWritten / 60;
  if (minutes <= 5) return 1;
  if (minutes <= 10) return 2;
  if (minutes <= 20) return 3;
  return 4;
}
