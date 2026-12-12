import { useEffect, useId, useRef, useState } from 'react';
import { formatWritingDate } from './formatWritingDate';
import { useSavedWritingText } from './useSavedWritingText';
import { WritingTimeRibbon } from './WritingTimeRibbon';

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
  const textarea = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const end = textarea.current?.value.length ?? 0;
    textarea.current?.setSelectionRange(end, end);
  }, []);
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
      <WritingTimeRibbon date={date} />
      <textarea
        aria-labelledby={dateId}
        value={text}
        onChange={(event) => setText(event.target.value)}
        lang="ja"
        spellCheck={false}
        ref={textarea}
        autoFocus
      />
    </>
  );
}
