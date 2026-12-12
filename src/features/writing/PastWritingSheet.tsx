import { PencilIcon } from '../../ui/PencilIcon';
import { formatWritingDate } from './formatWritingDate';

type PastWritingSheetProps = {
  date: Temporal.PlainDate;
  text: string;
  onReturnToToday: () => void;
};

export function PastWritingSheet({
  date,
  text,
  onReturnToToday,
}: PastWritingSheetProps) {
  return (
    <>
      <div className="writing-sheet-header">
        <h1 className="writing-date">{formatWritingDate(date)}</h1>
        <button
          type="button"
          className="writing-today-button"
          onClick={onReturnToToday}
        >
          <PencilIcon className="writing-today-icon" />
          Today
        </button>
      </div>
      <p className="writing-past-text" lang="ja">
        {text}
      </p>
    </>
  );
}
