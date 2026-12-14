import { PastWritingSheet } from './PastWritingSheet';
import { useWritingEntry } from './useWritingEntry';
import { WritingSheetEditor } from './WritingSheetEditor';
import './WritingSheet.css';

type WritingSheetProps = {
  date: Temporal.PlainDate;
  isToday: boolean;
  onReturnToToday: () => void;
  onContinue: () => void;
};

export function WritingSheet({
  date,
  isToday,
  onReturnToToday,
  onContinue,
}: WritingSheetProps) {
  const writingEntry = useWritingEntry(date);
  if (!writingEntry.isLoaded) return <section className="writing-sheet" />;
  const storedText = writingEntry.entry?.text ?? '';

  return (
    <section className="writing-sheet">
      {isToday ? (
        <WritingSheetEditor
          key={date.toString()}
          date={date}
          storedText={storedText}
          corrections={writingEntry.entry?.corrections ?? []}
        />
      ) : (
        <PastWritingSheet
          date={date}
          entry={writingEntry.entry}
          onReturnToToday={onReturnToToday}
          onContinue={onContinue}
        />
      )}
    </section>
  );
}
