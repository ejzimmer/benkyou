import { isDayWritten, type WritingEntry } from '../../domain/writing';
import { countMinutesWritten, describeWritingDay } from './describeWritingDay';
import './EntryList.css';

type EntryListProps = {
  entries: Map<string, WritingEntry>;
  pastDateOpened: Temporal.PlainDate | null;
  onOpenDay: (date: Temporal.PlainDate) => void;
};

export function EntryList({
  entries,
  pastDateOpened,
  onOpenDay,
}: EntryListProps) {
  const writtenEntries = [...entries.values()]
    .filter(isDayWritten)
    .sort((first, second) =>
      Temporal.PlainDate.compare(second.date, first.date),
    );

  return (
    <ol className="entry-list" aria-label="Entries">
      {writtenEntries.map((entry) => (
        <li key={entry.date.toString()}>
          <button
            type="button"
            aria-label={describeWritingDay(entry.date, entry)}
            aria-current={
              pastDateOpened?.equals(entry.date) ? 'date' : undefined
            }
            onClick={() => onOpenDay(entry.date)}
          >
            <span className="entry-list-day">{entry.date.day}</span>
            <span className="entry-list-text" lang="ja">
              {entry.text.trim().split('\n')[0]}
            </span>
            <span
              className="entry-list-minutes"
              title={`${countMinutesWritten(entry)} min`}
              style={{
                width: `${Math.min(countMinutesWritten(entry), 30) * 1.6 + 4}px`,
              }}
            />
          </button>
        </li>
      ))}
    </ol>
  );
}
