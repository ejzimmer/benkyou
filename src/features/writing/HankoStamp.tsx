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
};

export function HankoStamp({ entry, isToday, dateNumber }: HankoStampProps) {
  if (entry && isDayWritten(entry)) {
    return (
      <span className="hanko-stamp" data-shade={findStampShade(entry)}>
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
