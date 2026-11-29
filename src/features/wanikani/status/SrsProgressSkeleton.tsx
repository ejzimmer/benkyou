import { SrsVialSkeleton } from './SrsVialSkeleton';
import { SUBJECT_TYPES } from './types';

export function SrsProgressSkeleton() {
  return (
    <section className="srs-vials">
      {SUBJECT_TYPES.map((type, index) => (
        <SrsVialSkeleton key={type} type={type} index={index} />
      ))}
    </section>
  );
}
