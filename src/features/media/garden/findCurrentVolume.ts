import { getItemsByNumber } from './lists';
import { PrintSeries } from './types';

export function findCurrentVolume({ volumes, upTo }: PrintSeries) {
  const ordered = getItemsByNumber(volumes);
  const upToVolume = ordered.find(({ number }) => number === upTo?.volume);
  if (upToVolume && upTo) {
    const isFinished =
      upToVolume.pages !== undefined && upTo.page >= upToVolume.pages;
    return isFinished
      ? (ordered.find(({ number }) => number > upToVolume.number) ?? upToVolume)
      : upToVolume;
  }
  return ordered.find(({ status }) => status !== 'done') ?? ordered.at(-1);
}
