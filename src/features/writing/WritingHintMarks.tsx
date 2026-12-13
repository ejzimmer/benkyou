import type { WritingHint } from '../../domain/writingHints';
import './WritingHintMarks.css';

type WritingHintMarksProps = {
  text: string;
  hints: WritingHint[];
  openHint: WritingHint | undefined;
};

/** A copy of the writing, laid out exactly under the textarea, with its
 *  text invisible so only the hint underlines and the open hint show. */
export function WritingHintMarks({
  text,
  hints,
  openHint,
}: WritingHintMarksProps) {
  const pieces: React.ReactNode[] = [];
  let shownUpTo = 0;
  for (const hint of hints) {
    pieces.push(text.slice(shownUpTo, hint.start));
    pieces.push(
      <mark
        key={hint.start}
        className={
          hint === openHint ? 'writing-hint-mark open' : 'writing-hint-mark'
        }
      >
        {text.slice(hint.start, hint.end)}
      </mark>,
    );
    shownUpTo = hint.end;
  }
  pieces.push(text.slice(shownUpTo));

  return (
    <>
      <div className="writing-hint-marks" aria-hidden="true">
        {pieces}
        {'​'}
      </div>
      {openHint && (
        <p className="writing-hint-bubble" role="status">
          {openHint.hint}
        </p>
      )}
    </>
  );
}
