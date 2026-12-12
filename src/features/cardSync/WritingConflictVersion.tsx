import { useId } from 'react';
import type { WritingEntryRow } from '../../lib/db/schema';

type WritingConflictVersionProps = {
  heading: string;
  entry: WritingEntryRow;
  onKeep: () => void;
};

export function WritingConflictVersion({
  heading,
  entry,
  onKeep,
}: WritingConflictVersionProps) {
  const headingId = useId();

  return (
    <section className="writing-conflict-version" aria-labelledby={headingId}>
      <h3 id={headingId}>{heading}</h3>
      <p lang="ja">{entry.text}</p>
      <button
        type="button"
        className="btn primary blue"
        aria-describedby={headingId}
        onClick={onKeep}
      >
        Keep
      </button>
    </section>
  );
}
