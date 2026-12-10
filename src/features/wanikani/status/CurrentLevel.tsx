import { StopWatchIcon } from '../../../journal/icons/StopWatch';
import { Tooltip } from '../../../journal/controls/Tooltip';
import {
  formatDayMonthAndYear,
  getDateDaysAhead,
} from '../../../journal/dates';
import { CurrentLevelBadge } from './CurrentLevelBadge';
import { LevelRings } from './LevelRings';
import { countDaysOnLevel, predictDaysToFinish } from './levelPrediction';
import { calculateLevelProgress } from './levelProgress';
import { MAX_LEVEL, WaniKaniData } from './types';

function formatDaysOnLevel(days: number) {
  return days === 1 ? '1 day on this level' : `${days} days on this level`;
}

type CurrentLevelProps = { data: WaniKaniData };

export function CurrentLevel({ data }: CurrentLevelProps) {
  const { radical, kanji } = calculateLevelProgress(
    data.subjects,
    data.assignments,
    data.level,
  );

  const daysToFinish = predictDaysToFinish(data.levelProgressions, data.level);
  const daysOnLevel = countDaysOnLevel(data.levelProgressions, data.level);

  return (
    <section className="current-level" aria-label={`Level ${data.level}`}>
      <LevelRings radical={radical} kanji={kanji} />
      {daysOnLevel === undefined ? (
        <CurrentLevelBadge level={data.level} />
      ) : (
        <Tooltip label={formatDaysOnLevel(daysOnLevel)} position="top">
          {(triggerProps) => (
            <CurrentLevelBadge level={data.level} triggerProps={triggerProps} />
          )}
        </Tooltip>
      )}
      {daysToFinish !== undefined && (
        <Tooltip label={formatDayMonthAndYear(getDateDaysAhead(daysToFinish))}>
          {(triggerProps) => (
            <div {...triggerProps} className="days-remaining">
              <StopWatchIcon
                width="16px"
                role="img"
                aria-label="Days remaining"
                handAngleDegrees={((data.level - 1) / MAX_LEVEL) * 360}
              />
              {daysToFinish}
            </div>
          )}
        </Tooltip>
      )}
    </section>
  );
}
