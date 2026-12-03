import { AnswerInputs } from './AnswerInputs';
import { FieldError } from './FieldError';
import { ImagePreviewList } from './ImagePreviewList';
import { toReadingInput } from './readingInput';
import { isKanaOnly } from '../../domain/vocabularyContent';
import {
  addMissingKanjiLines,
  parseReadingsMapText,
} from '../../domain/readingsMap';
import type { VocabularyCardContent } from '../../domain/types';
import type { CardFieldsProps } from './CardFieldsProps';

export function VocabularyFields({
  content,
  setContent,
  errors,
  firstFieldRef,
  duplicateWarning,
  furiganaDraft,
  setFuriganaDraft,
  images,
}: CardFieldsProps<VocabularyCardContent>) {
  return (
    <>
      <AnswerInputs
        label="日本語で"
        renderPrimaryInput={(id) => (
          <input
            id={id}
            ref={firstFieldRef}
            className={errors.inputClass('wordJa')}
            value={content.wordJa}
            onChange={(e) => {
              const wordJa = e.target.value;
              const kanaOnly = isKanaOnly(wordJa);
              const reading = kanaOnly ? undefined : content.reading;
              const readingParts = kanaOnly ? {} : content.readingParts;
              setContent((v) => ({ ...v, wordJa, reading, readingParts }));
              errors.clearField('wordJa');
            }}
            required
          />
        )}
        alternates={content.alternateAnswers ?? []}
        onAlternatesChange={(alternateAnswers) =>
          setContent((v) => ({ ...v, alternateAnswers }))
        }
        primaryMessages={
          <>
            <FieldError err={errors.err} field="wordJa" />
            {duplicateWarning}
          </>
        }
      />
      <label>
        意味
        <input
          className={errors.inputClass('definitionsEn')}
          value={content.definitionsEn.join('; ')}
          onChange={(e) => {
            setContent({
              ...content,
              definitionsEn: e.target.value.split('; '),
            });
            errors.clearField('definitionsEn');
          }}
        />
      </label>
      <FieldError err={errors.err} field="definitionsEn" />
      <label>
        ひらがなで
        <input
          className={errors.inputClass('reading')}
          aria-label="読み方"
          value={content.reading ?? ''}
          onChange={(e) => {
            const reading = toReadingInput(e.target.value);
            setContent((v) => ({
              ...v,
              reading: reading || undefined,
              readingParts: {},
            }));
            errors.clearField('reading', 'definitionsEn');
          }}
        />
      </label>
      <FieldError err={errors.err} field="reading" />
      <label>
        例文
        <textarea
          className="input"
          rows={3}
          value={content.exampleSentences.join('\n')}
          onChange={(e) =>
            setContent({
              ...content,
              exampleSentences: e.target.value.split('\n'),
            })
          }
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
            setContent((v) => ({
              ...v,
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
            content.wordJa,
            ...content.exampleSentences,
          ]);
          setFuriganaDraft(next);
          setContent((v) => ({
            ...v,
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
