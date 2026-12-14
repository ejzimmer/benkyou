import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { WritingCorrection } from '../../domain/writing';
import { CorrectedWritingText } from './CorrectedWritingText';
import { formatWritingDate } from './formatWritingDate';
import { useSavedWritingText } from './useSavedWritingText';
import { WritingModeToggle } from './WritingModeToggle';
import { WritingTimeRibbon } from './WritingTimeRibbon';

type WritingSheetEditorProps = {
  date: Temporal.PlainDate;
  storedText: string;
  corrections: WritingCorrection[];
};

export function WritingSheetEditor({
  date,
  storedText,
  corrections,
}: WritingSheetEditorProps) {
  const [text, setText] = useState(storedText);
  const [lastStoredText, setLastStoredText] = useState(storedText);
  const [isCorrecting, setIsCorrecting] = useState(false);
  const dateId = useId();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [adoptedText, setAdoptedText] = useState(storedText);

  useLayoutEffect(() => {
    const end = adoptedText.length;
    textarea.current?.setSelectionRange(end, end);
  }, [adoptedText, isCorrecting]);
  const saveUnsavedText = useSavedWritingText(date, text, storedText);

  if (storedText !== lastStoredText) {
    setLastStoredText(storedText);
    const hasUnsavedEdits = text !== lastStoredText;
    if (!hasUnsavedEdits) {
      setText(storedText);
      setAdoptedText(storedText);
    }
  }

  function switchMode(correcting: boolean) {
    if (correcting) saveUnsavedText();
    setAdoptedText(text);
    setIsCorrecting(correcting);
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
        <WritingModeToggle isCorrecting={isCorrecting} onChange={switchMode} />
      </div>
      {isCorrecting ? (
        <CorrectedWritingText
          entry={{ date, text, secondsWritten: 0, corrections }}
        />
      ) : (
        <textarea
          aria-labelledby={dateId}
          value={text}
          onChange={(event) => setText(event.target.value)}
          lang="ja"
          spellCheck={false}
          ref={textarea}
          autoFocus
        />
      )}
    </>
  );
}
