import { PromptExtrasToggle } from './PromptExtrasToggle';
import { PromptExtrasContent } from './PromptExtrasContent';
import { RubySentence, RubyWord } from '../../ui/KanjiRuby';
import { getVocabExampleReadings } from './reviewFlowHelpers';
import { getWordJaReading } from '../../domain/vocabularyContent';
import { furiganaSegments } from '../../domain/readingsMap';
import type { PromptModeProps } from './PromptModeProps';

/**
 * Asking for the English meaning: show the Japanese word, with example
 * sentences hidden behind an expander (like the reading-quiz modes) so
 * they don't hand you free vocab/context clues before you've had a go at
 * the meaning yourself. Kanji readings stay available on hover/focus via
 * <RubyWord>. No typing input for this mode — it's answered aloud.
 */
export function VocabMeaningPrompt({
  card,
  column,
  extras,
}: PromptModeProps<'vocabulary'>) {
  if (column === 'answer') return null;
  const examples = card.content.exampleSentences.filter((s) => s.trim());
  const exampleReadings = getVocabExampleReadings(card.content);
  // `getWordJaReading`, not the raw `reading` field: a phrase word keeps its
  // whole-word reading in `readingParts`, and that reading outranks a
  // partial map just the same.
  const wordReading = getWordJaReading(card.content);
  const wordSegments = furiganaSegments(
    card.content.wordJa,
    card.content.readings,
    wordReading,
  );
  const hasHidden = examples.length > 0;
  return (
    <div className="stack prompt-extras-anchor">
      <div className="prompt-extras-row">
        <p className="prompt-main">
          {wordSegments ? (
            // The furigana map is what to show for this word — honor the
            // author's own per-kanji breakdown (e.g. narrowed to leave
            // okurigana un-annotated) instead of one flat ruby, showing
            // every entry they wrote and leaving the rest bare.
            wordSegments.map((s, i) =>
              s.reading?.trim() ? (
                <RubyWord key={i} surface={s.text} reading={s.reading} />
              ) : (
                <span key={i}>{s.text}</span>
              ),
            )
          ) : (
            // The map says nothing about this word — or annotates only
            // part of it while a whole-word reading exists — so fall back
            // to that reading rather than showing partial/no furigana.
            <RubyWord surface={card.content.wordJa} reading={wordReading} />
          )}
        </p>
        {hasHidden && (
          <PromptExtrasToggle extras={extras} label={'例文を表示'} />
        )}
      </div>
      {hasHidden && (
        <PromptExtrasContent extras={extras}>
          {examples.map((s, i) => (
            <p key={i} className="muted">
              <RubySentence
                sentence={s}
                gapMarker=""
                readings={exampleReadings}
              />
            </p>
          ))}
        </PromptExtrasContent>
      )}
    </div>
  );
}
