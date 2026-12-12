import { AnswerComparison } from '../../ui/AnswerComparison';
import { furiganaSegments } from '../../domain/readingsMap';
import { getWordJaReading } from '../../domain/vocabularyContent';
import { containsKanji } from '../../lib/japanese/kanji';
import { getReadingForDisplayedAnswer } from './reviewFlowHelpers';
import type { AnswerProps, VocabularyCard } from './reviewModeViewProps';
import './VocabWordFromClueAnswer.css';

export function VocabWordFromClueAnswer({
  card,
  typed,
  expected,
  answeredCorrectly,
}: AnswerProps<VocabularyCard>) {
  const reading = getReadingForDisplayedAnswer(
    getWordJaReading(card.content),
    expected,
  );
  // The furigana map alone is enough to annotate the word — a card with no
  // pronunciation field (e.g. 特殊な製法, furigana 特殊/製法) has no
  // whole-word reading at all, and one that only annotates some of its kanji
  // still has furigana worth showing over those.
  const segments = containsKanji(expected)
    ? furiganaSegments(expected, card.content.readings, reading)
    : undefined;
  const showRuby =
    containsKanji(expected) && (Boolean(reading?.trim()) || Boolean(segments));

  return (
    <div className="word-from-clue-result">
      {answeredCorrectly ? (
        <div className="word-from-clue-correct" role="group" aria-label="答え">
          {showRuby ? (
            <span
              className="ruby-hover word-from-clue-word"
              lang="ja"
              tabIndex={0}
            >
              {segments ? (
                segments.map((s, i) =>
                  s.reading?.trim() ? (
                    <ruby key={i}>
                      {s.text}
                      <rt>{s.reading}</rt>
                    </ruby>
                  ) : (
                    <span key={i}>{s.text}</span>
                  ),
                )
              ) : (
                <ruby>
                  {expected}
                  <rt>{reading}</rt>
                </ruby>
              )}
            </span>
          ) : (
            <span className="word-from-clue-word" lang="ja">
              {expected}
            </span>
          )}
          <span className="maru-mark" aria-hidden="true" />
          <span className="sr-only">正解です</span>
        </div>
      ) : (
        <AnswerComparison
          typed={typed}
          expected={expected}
          reading={reading}
          readings={card.content.readings}
          answeredCorrectly={answeredCorrectly}
        />
      )}
    </div>
  );
}
