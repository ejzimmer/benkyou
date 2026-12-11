import { TooltipTriggerProps } from '../../../journal/controls/Tooltip';
import { LevelBadge } from './LevelBadge';

type CurrentLevelBadgeProps = {
  level: number;
  triggerProps?: TooltipTriggerProps;
};

export function CurrentLevelBadge({
  level,
  triggerProps,
}: CurrentLevelBadgeProps) {
  return (
    <div
      {...triggerProps}
      className="current-level-badge"
      data-testid="level-badge"
    >
      <LevelBadge />
      <div className="level-number" aria-hidden="true">
        {level}
      </div>
    </div>
  );
}
