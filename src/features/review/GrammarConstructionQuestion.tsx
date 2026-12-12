import { TypingAnswerInput } from './TypingAnswerInput';
import { CardImageRow } from '../../ui/CardImageRow';
import { computeGapInputWidthStyle } from './gapInputWidth';
import { RubySentence } from '../../ui/KanjiRuby';
import { getReadingForConstruction } from './reviewFlowHelpers';
import {
  countGaps,
  replaceTypedGapValue,
  splitGapAnswers,
  splitTypedGapValues,
} from '../../domain/grammarGaps';
import { getConstructionForGap } from '../../domain/grammarContent';
import type { GrammarCard, QuestionProps } from './reviewModeViewProps';
import './GrammarConstructionQuestion.css';

/** Asking for the construction: the sentence with an input in each gap. */
export function GrammarConstructionQuestion({
  card,
  typed,
  onTypedChange,
  onTypedSubmit,
  revealed,
  focusKey,
}: QuestionProps<GrammarCard>) {
  const gapCount = countGaps(
    card.content.sentenceWithGap,
    card.content.gapMarker,
  );
  // One input per gap only when the construction already has a matching
  // number of comma-separated answers; otherwise every gap shares one input
  // (e.g. while the card is still being written).
  const usesPerGapInputs =
    gapCount > 1 &&
    splitGapAnswers(card.content.construction).length === gapCount;

  function getGapInputValue(gapIndex: number): string {
    return usesPerGapInputs
      ? splitTypedGapValues(typed, gapCount)[gapIndex]
      : typed;
  }

  function changeGapInput(gapIndex: number, value: string) {
    onTypedChange(
      usesPerGapInputs
        ? replaceTypedGapValue(typed, gapCount, gapIndex, value)
        : value,
    );
  }

  return (
    <div className="stack">
      <div className="prompt-main grammar-gap-sentence">
        <RubySentence
          sentence={card.content.sentenceWithGap}
          gapMarker={card.content.gapMarker}
          readings={card.content.readings}
          renderGap={
            revealed
              ? (gapIndex) => (
                  <span className="gap-filled">
                    {getGapInputValue(gapIndex) || '—'}
                  </span>
                )
              : (gapIndex) => {
                  const answerText = usesPerGapInputs
                    ? getConstructionForGap(card.content, gapIndex)
                    : card.content.construction;
                  return (
                    <TypingAnswerInput
                      value={getGapInputValue(gapIndex)}
                      onChange={(value) => changeGapInput(gapIndex, value)}
                      onSubmit={onTypedSubmit}
                      focusKey={focusKey}
                      className="inline-gap-input"
                      style={computeGapInputWidthStyle(
                        answerText,
                        getReadingForConstruction(
                          answerText,
                          card.content.readings,
                        ),
                      )}
                      ariaLabel={`空欄${gapIndex + 1}`}
                      autoFocus={gapIndex === 0}
                    />
                  );
                }
          }
        />
      </div>
      {card.content.translationEn.trim() && (
        <p className="muted">{card.content.translationEn}</p>
      )}
      <CardImageRow images={card.content.images} />
    </div>
  );
}
