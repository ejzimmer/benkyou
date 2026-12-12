import { findStreakLinks } from './findStreakLinks';
import { StampCell } from './StampCell';
import { useWritingEntries } from './useWritingEntries';
import './StampStrip.css';

const DAYS_SHOWN = 18;

type StampStripProps = {
  today: Temporal.PlainDate;
  pastDateOpened: Temporal.PlainDate | null;
  onOpenDay: (date: Temporal.PlainDate) => void;
};

export function StampStrip({
  today,
  pastDateOpened,
  onOpenDay,
}: StampStripProps) {
  const firstDate = today.subtract({ days: DAYS_SHOWN - 1 });
  const entries = useWritingEntries(firstDate, today);
  const dates = Array.from({ length: DAYS_SHOWN }, (_, index) =>
    firstDate.add({ days: index }),
  );

  return (
    <ol className="stamp-strip" aria-label="Recent days">
      {dates.map((date) => (
        <StampCell
          key={date.toString()}
          date={date}
          entry={entries.get(date.toString())}
          today={today}
          streakLinks={findStreakLinks(date, entries, today)}
          showsDateNumber={false}
          isOpened={pastDateOpened?.equals(date) ?? false}
          onOpenDay={onOpenDay}
        />
      ))}
    </ol>
  );
}
