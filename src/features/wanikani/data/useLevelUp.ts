import { useEffect, useState } from 'react';
import { getCelebratedLevel, saveCelebratedLevel } from './celebratedLevel';

export function useLevelUp(level: number | undefined) {
  const [celebratedLevel, setCelebratedLevel] = useState(getCelebratedLevel);

  useEffect(() => {
    if (celebratedLevel === null && level !== undefined) {
      saveCelebratedLevel(level);
      setCelebratedLevel(level);
    }
  }, [celebratedLevel, level]);

  function dismissLevelUp() {
    if (level === undefined) return;
    saveCelebratedLevel(level);
    setCelebratedLevel(level);
  }

  return {
    isLevelUp:
      level !== undefined &&
      celebratedLevel !== null &&
      level > celebratedLevel,
    dismissLevelUp,
  };
}
