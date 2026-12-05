import { TREE_SPECIES } from './treeSpecies';
import { PrintSeries, Volume } from './types';

const MIN_GROWN_LENGTH = 24;

export function findMinProgress({ type }: PrintSeries, { pages }: Volume) {
  return pages ? MIN_GROWN_LENGTH / TREE_SPECIES[type].measureLimb(pages) : 0;
}

export function readVolumeProgress(series: PrintSeries, volume: Volume) {
  const { upTo } = series;
  const { number, pages, status } = volume;
  if (status === 'done' || (upTo && upTo.volume > number)) return 1;
  if (!upTo || upTo.volume < number || !pages) return 0;
  return Math.min(
    1,
    Math.max(findMinProgress(series, volume), upTo.page / pages),
  );
}
