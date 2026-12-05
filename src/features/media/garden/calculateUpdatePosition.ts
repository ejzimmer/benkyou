import { PrintSeries, ProgressUpdate, Volume } from './types';
import { findMinProgress, readVolumeProgress } from './volumeProgress';

export function calculateUpdatePosition(
  series: PrintSeries,
  volume: Volume,
  { page }: ProgressUpdate,
) {
  const progress = readVolumeProgress(series, volume);
  const position =
    page === undefined || !volume.pages ? progress : page / volume.pages;
  return Math.min(
    progress,
    Math.max(findMinProgress(series, volume), position),
  );
}
