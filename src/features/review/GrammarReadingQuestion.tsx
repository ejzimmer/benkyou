import { CardImageRow } from '../../ui/CardImageRow';
import { PromptExtrasToggle } from './PromptExtrasToggle';
import { PromptExtrasContent } from './PromptExtrasContent';
import { getConstructionForGap } from '../../domain/grammarContent';
import { RubySentence } from '../../ui/KanjiRuby';
import type { GrammarCard, QuestionProps } from './reviewModeViewProps';

/**
 * Asking for the reading of the construction: the gap is filled with the
 * plain kanji (no ruby — that would give away the answer), and the
 * meaning/images hide behind an expander like the vocab reading quiz.
 */
export function GrammarReadingQuestion({
  card,
  extras,
}: QuestionProps<GrammarCard>) {
  const hasHidden =
    card.content.translationEn.trim().length > 0 ||
    card.content.images.length > 0;
  return (
    <div className="stack prompt-extras-anchor">
      <div className="prompt-extras-row">
        <p className="prompt-main grammar-gap-sentence">
          <RubySentence
            sentence={card.content.sentenceWithGap}
            gapMarker={card.content.gapMarker}
            readings={card.content.readings}
            renderGap={(gapIndex) => (
              <span className="construction-fill">
                {getConstructionForGap(card.content, gapIndex)}
              </span>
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
