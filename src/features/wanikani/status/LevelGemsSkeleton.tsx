import { LevelGemClusterSkeleton } from './LevelGemClusterSkeleton';
import { MAX_LEVEL } from './types';

const LEVELS = Array.from({ length: MAX_LEVEL }, (_, index) => index + 1);

export function LevelGemsSkeleton() {
  return (
    <div className="level-gems" aria-busy="true">
      {LEVELS.map((level) => (
        <LevelGemClusterSkeleton key={level} level={level} />
      ))}
    </div>
  );
}
