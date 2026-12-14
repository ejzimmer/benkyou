import { useState, type Ref } from 'react';
import { countCorrectionTags } from '../../domain/writing';
import { CloseIcon } from '../../ui/CloseIcon';
import { CorrectionTagRow } from './CorrectionTagRow';
import { useAllWritingCorrections } from './useAllWritingCorrections';
import './CorrectionsPanel.css';

type CorrectionsPanelProps = {
  ref: Ref<HTMLDialogElement>;
  onClose: () => void;
};

export function CorrectionsPanel({ ref, onClose }: CorrectionsPanelProps) {
  const corrections = useAllWritingCorrections();
  const tags = countCorrectionTags(
    corrections.map(({ correction }) => correction),
  );
  const mostUses = tags[0]?.count ?? 0;
  const [openTag, setOpenTag] = useState<string | null>(null);

  return (
    <dialog
      ref={ref}
      className="corrections-panel"
      aria-label="Corrections"
      closedby="any"
    >
      <header>
        <h2>Corrections</h2>
        <button
          type="button"
          aria-label="Close"
          title="Close"
          onClick={onClose}
        >
          <CloseIcon className="corrections-panel-icon" />
        </button>
      </header>
      <ul className="correction-tag-rows">
        {tags.map(({ tag, count }, index) => (
          <CorrectionTagRow
            key={tag}
            tag={tag}
            count={count}
            mostUses={mostUses}
            colourIndex={index}
            isOpen={tag === openTag}
            corrections={corrections.filter(
              ({ correction }) => correction.tag === tag,
            )}
            onToggle={() => setOpenTag(tag === openTag ? null : tag)}
          />
        ))}
      </ul>
    </dialog>
  );
}
