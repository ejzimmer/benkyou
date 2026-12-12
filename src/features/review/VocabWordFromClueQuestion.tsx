import { CardImageRow } from '../../ui/CardImageRow';
import { RubySentence } from '../../ui/KanjiRuby';
import {
  getClueExampleSentences,
  getVocabExampleReadings,
} from './reviewFlowHelpers';
import type { QuestionProps, VocabularyCard } from './reviewModeViewProps';
import './VocabWordFromClueQuestion.css';

/**
 * Asking for the Japanese word: show the English meaning, plus any example
 * sentences that keep the answer blanked out, plus images (sized to fit).
 */
export function VocabWordFromClueQuestion({
  card,
}: QuestionProps<VocabularyCard>) {
  const definitions = card.content.definitionsEn.filter((s) => s.trim());
  const examples = getClueExampleSentences(card.content);
  const exampleReadings = getVocabExampleReadings(card.content);
  return (
    <div className="stack">
      {definitions.length > 0 && (
        <div className="prompt-main">
          {definitions.map((d, i) => (
            <p key={i}>{d}</p>
          ))}
        </div>
      )}
      {examples.length > 0 && (
        <div className="example-sentences">
          {examples.map((s, i) => (
            <p key={i} className="muted">
              <RubySentence
                sentence={s}
                gapMarker=""
                readings={exampleReadings}
              />
            </p>
          ))}
        </div>
      )}
      <CardImageRow images={card.content.images} />
    </div>
  );
}
