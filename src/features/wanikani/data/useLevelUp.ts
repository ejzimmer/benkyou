import { useEffect, useState } from 'react';
import { getCelebratedLevel, saveCelebratedLevel } from './celebratedLevel';

export function useLevelUp(level: number | undefined) {
  const [celebratedLevel, setCelebratedLevel] = useState(getCelebratedLevel);
  if (celebratedLevel === null && level !== undefined) {
    setCelebratedLevel(level);
  }

  useEffect(() => {
    if (celebratedLevel !== null) saveCelebratedLevel(celebratedLevel);
  }, [celebratedLevel]);

  function dismissLevelUp() {
    if (level !== undefined) setCelebratedLevel(level);
  }

  return {
    isLevelUp:
      level !== undefined &&
      celebratedLevel !== null &&
      level > celebratedLevel,
    dismissLevelUp,
  };
}
