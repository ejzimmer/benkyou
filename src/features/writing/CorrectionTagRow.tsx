import type { DatedWritingCorrection } from '../../services/writing';

const TAG_COLOURS = ['#c7862b', '#5b7fb5', '#d9482b', '#8a62a8', '#6c9a5b'];

type CorrectionTagRowProps = {
  tag: string;
  count: number;
  mostUses: number;
  colourIndex: number;
  isOpen: boolean;
  corrections: DatedWritingCorrection[];
  onToggle: () => void;
};

export function CorrectionTagRow({
  tag,
  count,
  mostUses,
  colourIndex,
  isOpen,
  corrections,
  onToggle,
}: CorrectionTagRowProps) {
  return (
    <li className="correction-tag-row">
      <button type="button" aria-expanded={isOpen} onClick={onToggle}>
        <span className="correction-tag-name">{tag}</span>
        <span className="correction-tag-count">{count}</span>
        <span
          className="correction-tag-bar"
          style={{
            width: `${(count / mostUses) * 100}%`,
            background: TAG_COLOURS[colourIndex % TAG_COLOURS.length],
          }}
        />
      </button>
      {isOpen && (
        <ul className="correction-tag-list" aria-label={tag}>
          {corrections.map(({ date, correction }) => (
            <li key={correction.id} lang="ja">
              <span>
                <s>{correction.original}</s> →{' '}
                <span className="correction-tag-fix">
                  {correction.correction}
                </span>
              </span>
              <time dateTime={date.toString()}>
                {date.month}/{date.day}
              </time>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
