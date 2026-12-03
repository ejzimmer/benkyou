import { AnswerInputs } from './AnswerInputs';
import { FieldError } from './FieldError';
import { ImagePreviewList } from './ImagePreviewList';
import { toReadingInput } from './readingInput';
import { LabeledToggle } from '../../ui/LabeledToggle';
import { detectGapMarker } from '../../domain/grammarGaps';
import {
  addMissingKanjiLines,
  parseReadingsMapText,
} from '../../domain/readingsMap';
import type { GrammarCardContent } from '../../domain/types';
import type { CardFieldsProps } from './CardFieldsProps';

export function GrammarFields({
  content,
  setContent,
  errors,
  firstFieldRef,
  duplicateWarning,
  furiganaDraft,
  setFuriganaDraft,
  images,
}: CardFieldsProps<GrammarCardContent>) {
  return (
    <>
      <label>
        問題文
        <input
          ref={firstFieldRef}
          className={errors.inputClass('sentenceWithGap')}
          value={content.sentenceWithGap}
          onChange={(e) => {
            setContent({
              ...content,
              sentenceWithGap: e.target.value,
              gapMarker: detectGapMarker(e.target.value),
            });
            errors.clearField('sentenceWithGap', 'construction');
          }}
        />
      </label>
      <FieldError err={errors.err} field="sentenceWithGap" />
      <AnswerInputs
        label="答え"
        renderPrimaryInput={(id) => (
          <input
            id={id}
            className={errors.inputClass('construction')}
            value={content.construction}
            onChange={(e) => {
              setContent({ ...content, construction: e.target.value });
              errors.clearField('construction');
            }}
          />
        )}
        alternates={content.alternateAnswers ?? []}
        onAlternatesChange={(alternateAnswers) =>
          setContent((g) => ({ ...g, alternateAnswers }))
        }
        primaryMessages={
          <>
            <FieldError err={errors.err} field="construction" />
            {duplicateWarning}
          </>
        }
      />
      <LabeledToggle
        legend="テスト"
        name="grammar-sides"
        value={content.singleSided ? 'one' : 'both'}
        onChange={(sides) =>
          setContent({ ...content, singleSided: sides === 'one' })
        }
        options={[
          { value: 'both', label: '両面' },
          { value: 'one', label: '片面' },
        ]}
      />
      <label>
        意味
        <input
          className="input"
          value={content.translationEn}
          onChange={(e) =>
            setContent({ ...content, translationEn: e.target.value })
          }
        />
      </label>
      <label>
        ひらがなで
        <input
          className="input"
          aria-label="読み方"
          value={content.constructionReading ?? ''}
          onChange={(e) => {
            const reading = toReadingInput(e.target.value);
            setContent((g) => ({
              ...g,
              constructionReading: reading || undefined,
              constructionReadingParts: {},
            }));
          }}
        />
      </label>
      <label>
        ふりがな
        <textarea
          className="input"
          rows={4}
          aria-label="ふりがな"
          value={furiganaDraft}
          onChange={(e) => {
            const text = e.target.value;
            setFuriganaDraft(text);
            setContent((g) => ({
              ...g,
              readings: parseReadingsMapText(text),
            }));
          }}
        />
      </label>
      <button
        type="button"
        className="btn secondary align-end"
        aria-label="漢字入れる"
        onClick={() => {
          const next = addMissingKanjiLines(furiganaDraft, [
            content.construction,
            content.sentenceWithGap,
          ]);
          setFuriganaDraft(next);
          setContent((g) => ({
            ...g,
            readings: parseReadingsMapText(next),
          }));
        }}
      >
        漢字入れる
      </button>
      <label>
        紛らわしい言葉
        <textarea
          className="input"
          rows={2}
          aria-label="紛らわしい言葉"
          value={(content.confusedWith ?? []).join('\n')}
          onChange={(e) =>
            setContent({
              ...content,
              confusedWith: e.target.value.split('\n'),
            })
          }
        />
      </label>
      <fieldset className="plain">
        <legend>画像</legend>
        <ImagePreviewList
          imageIds={content.images}
          onRemove={images.onRemove}
          onAdd={images.onAdd}
          onPasteImages={images.onPaste}
          onPasteFailed={images.onPasteFailed}
        />
      </fieldset>
    </>
  );
}
