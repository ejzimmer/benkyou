import { useId, useLayoutEffect, useRef, useState } from 'react';
import { formatWritingDate } from './formatWritingDate';
import { useSavedWritingText } from './useSavedWritingText';
import { useWritingHints } from './useWritingHints';
import { WritingCheckButton } from './WritingCheckButton';
import { WritingHintMarks } from './WritingHintMarks';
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
  const [adoptedText, setAdoptedText] = useState(storedText);

  useLayoutEffect(() => {
    const end = adoptedText.length;
    textarea.current?.setSelectionRange(end, end);
  }, [adoptedText]);
  useSavedWritingText(date, text, storedText);
  const { hints, checkState, checkWriting } = useWritingHints(text);
  const [caret, setCaret] = useState<number | null>(null);
  const openHint =
    caret === null
      ? undefined
      : hints.find((hint) => hint.start <= caret && caret <= hint.end);

  function updateCaret(field: HTMLTextAreaElement) {
    const { selectionStart, selectionEnd } = field;
    setCaret(selectionStart === selectionEnd ? selectionStart : null);
  }

  if (storedText !== lastStoredText) {
    setLastStoredText(storedText);
    const hasUnsavedEdits = text !== lastStoredText;
    if (!hasUnsavedEdits) {
      setText(storedText);
      setAdoptedText(storedText);
    }
  }

  return (
    <>
      <div className="writing-sheet-header">
        <div>
          <h1 id={dateId} className="writing-date">
            {formatWritingDate(date)}
          </h1>
          <WritingTimeRibbon date={date} />
        </div>
        <WritingCheckButton
          checkState={checkState}
          hintCount={hints.length}
          onCheck={checkWriting}
        />
      </div>
      <div className="writing-hint-area">
        <textarea
          aria-labelledby={dateId}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onSelect={(event) => updateCaret(event.currentTarget)}
          onBlur={() => setCaret(null)}
          lang="ja"
          spellCheck={false}
          ref={textarea}
          autoFocus
        />
        <WritingHintMarks text={text} hints={hints} openHint={openHint} />
      </div>
    </>
  );
}
