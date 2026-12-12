import { useId, useState } from 'react';
import { formatWritingDate } from './formatWritingDate';
import { useSavedWritingText } from './useSavedWritingText';

type WritingSheetEditorProps = {
  date: Temporal.PlainDate;
  storedText: string;
};

export function WritingSheetEditor({
  date,
  storedText,
}: WritingSheetEditorProps) {
  const [text, setText] = useState(storedText);
  const [lastStoredText, setLastStoredText] = useState(storedText);
  const dateId = useId();
  useSavedWritingText(date, text, storedText);

  if (storedText !== lastStoredText) {
    setLastStoredText(storedText);
    const hasUnsavedEdits = text !== lastStoredText;
    if (!hasUnsavedEdits) setText(storedText);
  }

  return (
    <>
      <h1 id={dateId} className="writing-date">
        {formatWritingDate(date)}
      </h1>
      <textarea
        aria-labelledby={dateId}
        value={text}
        onChange={(event) => setText(event.target.value)}
        lang="ja"
        spellCheck={false}
        autoFocus
      />
    </>
  );
}
