import { RubySegment, RubySentence } from '../../ui/KanjiRuby';
import { countGaps, splitGapAnswers } from '../../domain/grammarGaps';
import type { PromptModeProps } from './PromptModeProps';

export function GrammarMeaningPrompt({
  card,
  column,
}: PromptModeProps<'grammar'>) {
  if (column === 'answer') return null;
  const sentence = card.content.sentenceWithGap;
  const construction = card.content.construction;

  // Fill the gap(s) with the construction so the whole sentence is asked,
  // with the construction highlighted. When the construction has as many
  // comma-separated answers (using either "," or "、") as there are gaps,
  // map one answer per gap.
  const gapCount = countGaps(sentence, card.content.gapMarker);
  const parts = splitGapAnswers(construction);
  const fillFor = (gapIndex: number) =>
    parts.length === gapCount
      ? (parts[gapIndex] ?? construction)
      : construction;

  return (
    <div className="stack">
      <p className="prompt-main grammar-gap-sentence">
        <RubySentence
          sentence={sentence}
          gapMarker={card.content.gapMarker}
          readings={card.content.readings}
          renderGap={(gapIndex) => {
            const fill = fillFor(gapIndex);
            return (
              <span className="construction-fill">
                {/* Per cluster, like the sentence around it: a map that
                    annotates only part of the answer must not have one of
                    its entries stretched over the whole thing. */}
                <RubySegment segment={fill} readings={card.content.readings} />
              </span>
            );
          }}
        />
      </p>
    </div>
  );
}
