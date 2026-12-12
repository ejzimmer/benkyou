import { isDayWritten, type WritingEntry } from '../../domain/writing';
import { describeWritingDay } from './describeWritingDay';
import { formatWritingDate } from './formatWritingDate';
import type { StreakLinks } from './findStreakLinks';
import { HankoStamp } from './HankoStamp';
import './StampCell.css';

type StampCellProps = {
  date: Temporal.PlainDate;
  entry: WritingEntry | undefined;
  today: Temporal.PlainDate;
  streakLinks: StreakLinks;
  showsDateNumber: boolean;
  isOpened: boolean;
  onOpenDay: (date: Temporal.PlainDate) => void;
};

export function StampCell({
  date,
  entry,
  today,
  streakLinks,
  showsDateNumber,
  isOpened,
  onOpenDay,
}: StampCellProps) {
  const isToday = date.equals(today);
  const canOpen = isDayWritten(entry) || isToday;
  const stamp = (
    <HankoStamp
      entry={entry}
      isToday={isToday}
      dateNumber={showsDateNumber ? date.day : undefined}
      isSelected={isOpened}
    />
  );
  const buttonLabel = isOpened
    ? `Continue writing from ${formatWritingDate(date)}`
    : describeWritingDay(date, entry);

  return (
    <li
      className="stamp-cell"
      data-joins-previous={streakLinks.joinsPrevious || undefined}
      data-joins-next={streakLinks.joinsNext || undefined}
      data-future={Temporal.PlainDate.compare(date, today) > 0 || undefined}
    >
      {canOpen ? (
        <button
          type="button"
          aria-label={buttonLabel}
          aria-current={isOpened ? 'date' : undefined}
          title={buttonLabel}
          onClick={(event) => {
            const isDoubleClick = event.detail > 1;
            if (!isDoubleClick) onOpenDay(date);
          }}
        >
          {stamp}
        </button>
      ) : (
        <span title={describeWritingDay(date, entry)}>{stamp}</span>
      )}
    </li>
  );
}
