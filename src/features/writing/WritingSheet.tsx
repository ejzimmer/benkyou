import { useWritingEntry } from './useWritingEntry';
import { WritingSheetEditor } from './WritingSheetEditor';
import './WritingSheet.css';

type WritingSheetProps = {
  date: Temporal.PlainDate;
};

export function WritingSheet({ date }: WritingSheetProps) {
  const writingEntry = useWritingEntry(date);

  return (
    <section className="writing-sheet">
      {writingEntry.isLoaded && (
        <WritingSheetEditor
          key={date.toString()}
          date={date}
          storedText={writingEntry.entry?.text ?? ''}
        />
      )}
    </section>
  );
}
