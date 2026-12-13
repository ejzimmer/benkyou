import type { WritingEntry } from '../../domain/writing';
import { PencilIcon } from '../../ui/PencilIcon';
import { CorrectedWritingText } from './CorrectedWritingText';
import { formatWritingDate } from './formatWritingDate';
import { HankoStamp } from './HankoStamp';
import { WritingTimeRibbon } from './WritingTimeRibbon';

type PastWritingSheetProps = {
  date: Temporal.PlainDate;
  entry: WritingEntry | undefined;
  onReturnToToday: () => void;
  onContinue: () => void;
};

export function PastWritingSheet({
  date,
  entry,
  onReturnToToday,
  onContinue,
}: PastWritingSheetProps) {
  const continueLabel = `Continue writing from ${formatWritingDate(date)}`;

  return (
    <>
      <div className="writing-sheet-header">
        <div>
          <h1 className="writing-date">{formatWritingDate(date)}</h1>
          <WritingTimeRibbon date={date} />
        </div>
        <div className="writing-sheet-buttons">
          <button
            type="button"
            className="writing-continue-button"
            aria-label={continueLabel}
            title={continueLabel}
            onClick={onContinue}
          >
            <HankoStamp entry={entry} isToday={false} isSelected />
          </button>
          <button
            type="button"
            className="writing-today-button"
            onClick={onReturnToToday}
          >
            <PencilIcon className="writing-today-icon" />
            Today
          </button>
        </div>
      </div>
      {entry ? (
        <CorrectedWritingText entry={entry} />
      ) : (
        <p className="writing-past-text" lang="ja" />
      )}
    </>
  );
}
