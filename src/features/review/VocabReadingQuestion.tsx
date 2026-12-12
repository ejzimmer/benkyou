import { CardImageRow } from '../../ui/CardImageRow';
import { PromptExtrasToggle } from './PromptExtrasToggle';
import { PromptExtrasContent } from './PromptExtrasContent';
import { RubySentence } from '../../ui/KanjiRuby';
import { getPhraseReadingSegments } from '../../domain/vocabularyContent';
import { deriveFurigana, type LabeledReading } from '../../domain/readingsMap';
import type { QuestionProps, VocabularyCard } from './reviewModeViewProps';
import './VocabReadingQuestion.css';

/**
 * Asking for the Japanese reading: show only the kanji. Everything that could
 * give the reading away (images, meanings, examples) hides behind an expander.
 */
export function VocabReadingQuestion({
  card,
  extras,
}: QuestionProps<VocabularyCard>) {
  const definitions = card.content.definitionsEn.filter((s) => s.trim());
  const examples = card.content.exampleSentences.filter((s) => s.trim());
  // The furigana map is seeded from the tested reading (whole-word or
  // per-segment), so it normally contains an entry for the word itself —
  // that's exactly this mode's answer, and must not leak through the
  // "hidden" example-sentence furigana before reveal. A tested label
  // isn't necessarily a substring of wordJa (e.g. a dictionary-form
  // reading for a conjugated word), so derive the exact keys that would
  // be seeded from what's actually tested, rather than guessing via a
  // substring match.
  const testedParts: LabeledReading[] = card.content.reading?.trim()
    ? [{ label: card.content.wordJa, reading: card.content.reading }]
    : (getPhraseReadingSegments(card.content) ?? []).map((s) => ({
        label: s.text,
        reading: s.reading ?? '',
      }));
  // Exclude both the raw tested label (結論, 至る) and its auto-seeded
  // kanji-only-stripped form (至) — a hand-maintained readings map may
  // use either convention.
  const quizzedFuriganaKeys = new Set([
    ...testedParts.map((p) => p.label),
    ...Object.keys(deriveFurigana(testedParts)),
  ]);
  const exampleReadings = Object.fromEntries(
    Object.entries(card.content.readings ?? {}).filter(
      ([k]) => !quizzedFuriganaKeys.has(k),
    ),
  );
  const hasHidden =
    definitions.length > 0 ||
    examples.length > 0 ||
    card.content.images.length > 0;
  return (
    <div className="stack prompt-extras-anchor">
      <div className="prompt-extras-row">
        <p className="prompt-main">{card.content.wordJa}</p>
        {hasHidden && (
          <PromptExtrasToggle
            extras={extras}
            label={'意味・例文・画像を表示'}
          />
        )}
      </div>
      {hasHidden && (
        <PromptExtrasContent extras={extras}>
          <>
            {definitions.length > 0 && (
              <ul className="meanings-list">
                {definitions.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            )}
            {examples.map((s, i) => (
              <p key={i} className="muted">
                <RubySentence
                  sentence={s}
                  gapMarker=""
                  readings={exampleReadings}
                />
              </p>
            ))}
            <CardImageRow images={card.content.images} />
          </>
        </PromptExtrasContent>
      )}
    </div>
  );
}
