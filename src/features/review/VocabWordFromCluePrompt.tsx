import { TypingAnswerInput } from './TypingAnswerInput';
import { KanjiWarning } from './KanjiWarning';
import { CardImageRow } from '../../ui/CardImageRow';
import { RubySentence } from '../../ui/KanjiRuby';
import {
  getClueExampleSentences,
  getVocabExampleReadings,
} from './reviewFlowHelpers';
import type { PromptModeProps } from './PromptModeProps';
import './VocabWordFromCluePrompt.css';

/**
 * Asking for the Japanese word: show the English meaning, plus any example
 * sentences that keep the answer blanked out, plus images (sized to fit).
 */
export function VocabWordFromCluePrompt({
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
}: PromptModeProps<'vocabulary'>) {
  if (column === 'question') {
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

  if (revealed) return null;
  return (
    <div className="stack word-from-clue-input">
      <div className="answer-input-anchor">
        <label>
          <span className="input-label-text">日本語で</span>
          <TypingAnswerInput
            value={typed}
            onChange={onTypedChange}
            onSubmit={onTypedSubmit}
            focusKey={focusKey}
          />
        </label>
        {latinWarn && <p className="error">解答は日本語で入力してください。</p>}
        {kanjiWarn && <KanjiWarning />}
        {confusedMatch && (
          <p className="error">
            「{confusedMatch}」は、このカードの解答と似ています。
          </p>
        )}
      </div>
    </div>
  );
}
