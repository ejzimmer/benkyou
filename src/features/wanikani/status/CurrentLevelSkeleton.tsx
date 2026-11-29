import { LevelBadge } from './LevelBadge';
import { LoadingRings } from './LoadingRings';

export function CurrentLevelSkeleton() {
  return (
    <section className="current-level" aria-label="Level" aria-busy="true">
      <LoadingRings />
      <div className="current-level-badge">
        <LevelBadge />
      </div>
      <div className="days-remaining">&nbsp;</div>
    </section>
  );
}
