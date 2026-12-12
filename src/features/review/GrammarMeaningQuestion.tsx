import { RubySegment, RubySentence } from '../../ui/KanjiRuby';
import { getConstructionForGap } from '../../domain/grammarContent';
import type { GrammarCard, QuestionProps } from './reviewModeViewProps';

/** Asking for the meaning: the whole sentence, its gaps filled with the
 * construction and highlighted. */
export function GrammarMeaningQuestion({ card }: QuestionProps<GrammarCard>) {
  return (
    <div className="stack">
      <p className="prompt-main grammar-gap-sentence">
        <RubySentence
          sentence={card.content.sentenceWithGap}
          gapMarker={card.content.gapMarker}
          readings={card.content.readings}
          renderGap={(gapIndex) => (
            <span className="construction-fill">
              {/* Per cluster, like the sentence around it: a map that
                  annotates only part of the answer must not have one of
                  its entries stretched over the whole thing. */}
              <RubySegment
                segment={getConstructionForGap(card.content, gapIndex)}
                readings={card.content.readings}
              />
            </span>
          )}
        />
      </p>
    </div>
  );
}
