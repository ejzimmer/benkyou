import {
  findStampShade,
  isDayWritten,
  type WritingEntry,
} from '../../domain/writing';
import './HankoStamp.css';

type HankoStampProps = {
  entry: WritingEntry | undefined;
  isToday: boolean;
  dateNumber?: number;
  isSelected?: boolean;
};

export function HankoStamp({
  entry,
  isToday,
  dateNumber,
  isSelected = false,
}: HankoStampProps) {
  if (entry && isDayWritten(entry)) {
    return (
      <span
        className="hanko-stamp"
        data-shade={findStampShade(entry)}
        data-selected={isSelected || undefined}
      >
        書
      </span>
    );
  }
  if (isToday) {
    return (
      <span className="hanko-stamp" data-today>
        書
      </span>
    );
  }
  return (
    <span className="hanko-stamp" data-unwritten>
      {dateNumber}
    </span>
  );
}
