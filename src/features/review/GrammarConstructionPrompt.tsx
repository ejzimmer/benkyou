import { TypingAnswerInput } from './TypingAnswerInput';
import { KanjiWarning } from './KanjiWarning';
import { CardImageRow } from '../../ui/CardImageRow';
import { computeGapInputWidthStyle } from './gapInputWidth';
import { RubySentence } from '../../ui/KanjiRuby';
import { getReadingForConstruction } from './reviewFlowHelpers';
import {
  countGaps,
  GAP_ANSWER_JOIN,
  splitGapAnswers,
  splitTypedGapValues,
} from '../../domain/grammarGaps';
import type { PromptModeProps } from './PromptModeProps';
import './GrammarConstructionPrompt.css';

export function GrammarConstructionPrompt({
  card,
  column,
  typed,
  onTypedChange,
  kanjiWarn,
  latinWarn,
  confusedMatch,
  onTypedSubmit,
  revealed,
  focusKey,
}: PromptModeProps<'grammar'>) {
  if (column === 'question') {
    const gapCount = countGaps(
      card.content.sentenceWithGap,
      card.content.gapMarker,
    );
    // Only split into one input per gap when the construction already has a
    // matching number of comma-separated answers — otherwise fall back to a
    // single shared input at every gap (e.g. while the card is still being
    // authored, or for the common single-gap case).
    const construction = card.content.construction;
    const constructionParts = splitGapAnswers(construction);
    const usesPerGapInputs =
      gapCount > 1 && constructionParts.length === gapCount;

    function getGapInputValue(gapIndex: number): string {
      return usesPerGapInputs
        ? (splitTypedGapValues(typed, gapCount)[gapIndex] ?? '')
        : typed;
    }

    function onGapInputChange(gapIndex: number, value: string) {
      if (!usesPerGapInputs) {
        onTypedChange(value);
        return;
      }
      const parts = splitTypedGapValues(typed, gapCount);
      parts[gapIndex] = value;
      onTypedChange(parts.join(GAP_ANSWER_JOIN));
    }

    function getGapAnswerText(gapIndex: number): string {
      return usesPerGapInputs
        ? (constructionParts[gapIndex] ?? construction)
        : construction;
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
                    const answerText = getGapAnswerText(gapIndex);
                    return (
                      <TypingAnswerInput
                        value={getGapInputValue(gapIndex)}
                        onChange={(value) => onGapInputChange(gapIndex, value)}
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

  // The gap's input lives inline in the question sentence, so the answer
  // column only ever needs to show validation warnings, with no input of
  // its own to anchor them against.
  if (revealed) return null;
  return (
    <div className="stack">
      {latinWarn && <p className="error">解答は日本語で入力してください。</p>}
      {kanjiWarn && <KanjiWarning />}
      {confusedMatch && (
        <p className="error">
          「{confusedMatch}」は、このカードの解答と似ています。
        </p>
      )}
    </div>
  );
}
