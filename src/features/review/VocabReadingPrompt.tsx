import { TypingAnswerInput } from './TypingAnswerInput';
import { CardImageRow } from '../../ui/CardImageRow';
import { PromptExtrasToggle } from './PromptExtrasToggle';
import { PromptExtrasContent } from './PromptExtrasContent';
import { RubySentence } from '../../ui/KanjiRuby';
import { GAP_ANSWER_JOIN, splitTypedGapValues } from '../../domain/grammarGaps';
import { getPhraseReadingSegments } from '../../domain/vocabularyContent';
import { deriveFurigana, type LabeledReading } from '../../domain/readingsMap';
import type { PromptModeProps } from './PromptModeProps';
import './VocabReadingPrompt.css';

/**
 * Asking for the Japanese reading: show only the kanji. Everything that could
 * give the reading away (images, meanings, examples) hides behind an expander.
 */
export function VocabReadingPrompt({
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
}: PromptModeProps<'vocabulary'>) {
  const wordSegments = card.content.reading?.trim()
    ? []
    : (getPhraseReadingSegments(card.content) ?? []);
  const kanjiSegments = wordSegments.filter((s) => s.reading?.trim());
  const usesPerSegmentInputs = kanjiSegments.length > 1;

  if (column === 'question') {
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
      : kanjiSegments.map((s) => ({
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
