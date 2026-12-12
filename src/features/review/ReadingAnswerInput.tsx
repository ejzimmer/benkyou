import { TypingAnswerInput } from './TypingAnswerInput';
import { AnswerWarningMessage } from './AnswerWarningMessage';
import {
  replaceTypedGapValue,
  splitTypedGapValues,
} from '../../domain/grammarGaps';
import { getQuizzedReadingSegments } from './reviewFlowHelpers';
import type { Card } from '../../domain/types';
import type { AnswerInputProps } from './reviewModeViewProps';

/** One hiragana input for the whole reading, or one per kanji cluster when
 * the card's reading is split that way. */
export function ReadingAnswerInput({
  card,
  typed,
  onTypedChange,
  warning,
  onTypedSubmit,
  focusKey,
}: AnswerInputProps<Card>) {
  const segments = getQuizzedReadingSegments(card);
  return (
    <div className="stack">
      <div className="answer-input-anchor">
        {segments ? (
          <div className="phrase-reading-inputs">
            {segments.map((segment, index) => (
              <label key={index} className="phrase-reading-input">
                <span className="input-label-text">
                  {segment.text}（ひらがなで）
                </span>
                <TypingAnswerInput
                  value={splitTypedGapValues(typed, segments.length)[index]}
                  onChange={(value) =>
                    onTypedChange(
                      replaceTypedGapValue(
                        typed,
                        segments.length,
                        index,
                        value,
                      ),
                    )
                  }
                  onSubmit={onTypedSubmit}
                  focusKey={focusKey}
                  autoComplete="off"
                  autoFocus={index === 0}
                  ariaLabel={`${segment.text}の読み方`}
                />
              </label>
            ))}
          </div>
        ) : (
          <label>
            <span className="input-label-text">ひらがなで</span>
            <TypingAnswerInput
              value={typed}
              onChange={onTypedChange}
              onSubmit={onTypedSubmit}
              focusKey={focusKey}
              autoComplete="off"
            />
          </label>
        )}
        <AnswerWarningMessage warning={warning} />
      </div>
    </div>
  );
}
