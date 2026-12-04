import { TypingAnswerInput } from './TypingAnswerInput';
import { CardImageRow } from '../../ui/CardImageRow';
import { PromptExtrasToggle } from './PromptExtrasToggle';
import { PromptExtrasContent } from './PromptExtrasContent';
import { getConstructionReadingSegments } from '../../domain/grammarContent';
import { RubySentence } from '../../ui/KanjiRuby';
import {
  countGaps,
  GAP_ANSWER_JOIN,
  splitGapAnswers,
  splitTypedGapValues,
} from '../../domain/grammarGaps';
import type { PromptModeProps } from './PromptModeProps';

/**
 * Asking for the reading of the construction: the gap is filled with the
 * plain kanji (no ruby — that would give away the answer), and the
 * meaning/images hide behind an expander like the vocab reading quiz.
 */
export function GrammarReadingPrompt({
  card,
  column,
  typed,
  onTypedChange,
  readingWarn,
  nWarn,
  onTypedSubmit,
  revealed,
  focusKey,
  extras,
}: PromptModeProps<'grammar'>) {
  const sentence = card.content.sentenceWithGap;
  const construction = card.content.construction;
  // For a multi-gap sentence with one comma-separated answer per gap, fill
  // each gap with its own answer rather than the whole comma-joined
  // construction — mirroring GrammarMeaningPrompt's fillFor.
  const gapCount = countGaps(sentence, card.content.gapMarker);
  const constructionParts = splitGapAnswers(construction);
  const fillFor = (gapIndex: number) =>
    constructionParts.length === gapCount
      ? (constructionParts[gapIndex] ?? construction)
      : construction;
  const segments = getConstructionReadingSegments(card.content) ?? [];
  const kanjiSegments = segments.filter((s) => s.reading?.trim());
  const usesPerSegmentInputs = kanjiSegments.length > 1;

  if (column === 'question') {
    const hasHidden =
      card.content.translationEn.trim().length > 0 ||
      card.content.images.length > 0;
    return (
      <div className="stack prompt-extras-anchor">
        <div className="prompt-extras-row">
          <p className="prompt-main grammar-gap-sentence">
            <RubySentence
              sentence={sentence}
              gapMarker={card.content.gapMarker}
              readings={card.content.readings}
              renderGap={(gapIndex) => (
                <span className="construction-fill">{fillFor(gapIndex)}</span>
              )}
            />
          </p>
          {hasHidden && (
            <PromptExtrasToggle extras={extras} label={'意味・画像を表示'} />
          )}
        </div>
        {hasHidden && (
          <PromptExtrasContent extras={extras}>
            <>
              {card.content.translationEn.trim() && (
                <p>{card.content.translationEn}</p>
              )}
              <CardImageRow images={card.content.images} />
            </>
          </PromptExtrasContent>
        )}
      </div>
    );
  }

  if (revealed) return null;

  function getSegmentInputValue(i: number) {
    return usesPerSegmentInputs
      ? (splitTypedGapValues(typed, kanjiSegments.length)[i] ?? '')
      : typed;
  }
  function onSegInputChange(i: number, value: string) {
    if (!usesPerSegmentInputs) {
      onTypedChange(value);
      return;
    }
    const parts = splitTypedGapValues(typed, kanjiSegments.length);
    parts[i] = value;
    onTypedChange(parts.join(GAP_ANSWER_JOIN));
  }

  return (
    <div className="stack">
      <div className="answer-input-anchor">
        {usesPerSegmentInputs ? (
          <div className="phrase-reading-inputs">
            {kanjiSegments.map((seg, i) => (
              <label key={i} className="phrase-reading-input">
                <span className="input-label-text">
                  {seg.text}（ひらがなで）
                </span>
                <TypingAnswerInput
                  value={getSegmentInputValue(i)}
                  onChange={(value) => onSegInputChange(i, value)}
                  onSubmit={onTypedSubmit}
                  focusKey={focusKey}
                  autoComplete="off"
                  autoFocus={i === 0}
                  ariaLabel={`${seg.text}の読み方`}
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
        {readingWarn && (
          <p className="error">読み方には、ひらがなのみを使用してください。</p>
        )}
        {nWarn && (
          <p className="error">
            「ん」が抜けているようです。母音の前や「や/ゆ/よ」の前では、「nn」と入力してみてください。
          </p>
        )}
      </div>
    </div>
  );
}
