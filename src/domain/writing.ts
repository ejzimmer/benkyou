export type WritingEntry = {
  date: Temporal.PlainDate;
  text: string;
  secondsWritten: number;
};

export function isDayWritten(entry: WritingEntry | undefined): boolean {
  return entry !== undefined && entry.text.trim() !== '';
}
