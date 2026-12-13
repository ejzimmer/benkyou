import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  buildCorrectionCardSentence,
  type CorrectionTag,
  type WritingCorrection,
  type WritingEntry,
} from '../../domain/writing';
import {
  changeWritingCorrectionTag,
  deleteWritingCorrection,
} from '../../services/writing';
import { CardPlusIcon } from '../../ui/CardPlusIcon';
import { TrashIcon } from '../../ui/TrashIcon';
import { CorrectionTagInput } from './CorrectionTagInput';

const GAP_MARKER = '___';

type CorrectionDetailsProps = {
  entry: WritingEntry;
  correction: WritingCorrection;
  tags: CorrectionTag[];
  onDeleted: () => void;
};

export function CorrectionDetails({
  entry,
  correction,
  tags,
  onDeleted,
}: CorrectionDetailsProps) {
  const navigate = useNavigate();
  const [tag, setTag] = useState(correction.tag ?? '');
  const unsavedTag = useRef<string | null>(null);

  function saveTag() {
    unsavedTag.current = null;
    if (tag.trim() === (correction.tag ?? '')) return;
    void changeWritingCorrectionTag(entry.date, correction.id, tag.trim());
  }

  function editTag(editedTag: string) {
    setTag(editedTag);
    unsavedTag.current = editedTag.trim();
  }

  useEffect(
    () => () => {
      const editedTag = unsavedTag.current;
      if (editedTag === null || editedTag === (correction.tag ?? '')) return;
      void changeWritingCorrectionTag(entry.date, correction.id, editedTag);
    },
    [entry.date, correction.id, correction.tag],
  );

  function makeCard() {
    const sentence = buildCorrectionCardSentence(
      entry.text,
      entry.corrections,
      correction,
      GAP_MARKER,
    );
    const search = new URLSearchParams({
      vocab: '0',
      sentence,
      answer: correction.correction,
    });
    navigate(`/cards/new?${search}`);
  }

  async function deleteCorrection() {
    unsavedTag.current = null;
    await deleteWritingCorrection(entry.date, correction.id);
    onDeleted();
  }

  return (
    <form
      className="correction-details"
      aria-label={`Correction of ${correction.original}`}
      onSubmit={(event) => {
        event.preventDefault();
        saveTag();
      }}
    >
      <CorrectionTagInput
        value={tag}
        tags={tags}
        onChange={editTag}
        onBlur={saveTag}
      />
      <div className="correction-form-row correction-details-buttons">
        <button
          type="button"
          className="correction-make-card"
          aria-label="Make card"
          title="Make card"
          onClick={makeCard}
        >
          <CardPlusIcon className="correction-button-icon" />
        </button>
        <button
          type="button"
          className="correction-delete"
          aria-label="Delete correction"
          title="Delete correction"
          onClick={() => void deleteCorrection()}
        >
          <TrashIcon className="correction-button-icon" />
        </button>
      </div>
    </form>
  );
}
