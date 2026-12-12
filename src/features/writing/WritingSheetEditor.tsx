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
  const dateId = useId();
  useSavedWritingText(date, text);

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
