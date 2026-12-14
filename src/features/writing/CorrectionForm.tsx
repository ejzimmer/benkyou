import { useState } from 'react';
import type { CorrectionTag } from '../../domain/writing';
import { CheckIcon } from '../../ui/CheckIcon';
import { CorrectionTagInput } from './CorrectionTagInput';

type CorrectionFormProps = {
  original: string;
  tags: CorrectionTag[];
  onSave: (correction: string, tag: string) => void;
};

export function CorrectionForm({
  original,
  tags,
  onSave,
}: CorrectionFormProps) {
  const [correction, setCorrection] = useState(original);
  const [tag, setTag] = useState('');

  return (
    <form
      className="correction-form"
      aria-label={`Correct ${original}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (correction.trim()) onSave(correction.trim(), tag.trim());
      }}
    >
      <div className="correction-form-row">
        <input
          className="correction-input"
          aria-label="Correction"
          lang="ja"
          value={correction}
          onChange={(event) => setCorrection(event.target.value)}
          autoFocus
        />
        <button
          type="submit"
          className="correction-save"
          aria-label="Save correction"
          title="Save correction"
        >
          <CheckIcon className="correction-button-icon" />
        </button>
      </div>
      <CorrectionTagInput value={tag} tags={tags} onChange={setTag} />
    </form>
  );
}
