import { CSSProperties } from 'react';
import { SUBJECT_TYPE_LABELS } from './subjectTypeLabels';
import { SRS_GROUPS, SrsGroup, SubjectType } from './types';
import { SvgTooltip } from '../../../journal/controls/SvgTooltip';
import { calculateLiquidLayers, createBubbles } from './vialGeometry';
import {
  LIQUID_BOTTOM,
  LIQUID_TOP,
  VIAL_HEIGHT,
  VIAL_WIDTH,
  VialGlass,
} from './VialGlass';

const BUBBLE_COUNT = 9;

type SrsVialProps = {
  type: SubjectType;
  index: number;
  total: number;
  counts: Record<SrsGroup, number>;
};

export function SrsVial({ type, index, total, counts }: SrsVialProps) {
  const label = SUBJECT_TYPE_LABELS[type];
  const description = SRS_GROUPS.map(
    (group) => `${counts[group]} ${group}`,
  ).join(', ');
  const { layers, surfaceY } = calculateLiquidLayers(
    counts,
    total,
    LIQUID_TOP,
    LIQUID_BOTTOM,
  );
  const bubbles = createBubbles(BUBBLE_COUNT, index + 1, {
    left: 14,
    right: VIAL_WIDTH - 14,
    bottom: LIQUID_BOTTOM - 6,
    surfaceY: surfaceY + 2,
  });
  const liquidClipId = `wanikani-status-liquid-${type}`;

  return (
    <VialGlass type={type} label={`${label}: ${description} of ${total}`}>
      <clipPath id={liquidClipId}>
        <rect x="0" y={surfaceY} width={VIAL_WIDTH} height={VIAL_HEIGHT} />
      </clipPath>
      {layers.map(({ group, y, height }) => (
        <SvgTooltip key={group} content={`${counts[group]} ${group}`}>
          {(triggerProps) => (
            <rect
              {...triggerProps}
              x="0"
              y={y}
              width={VIAL_WIDTH}
              height={height + 0.5}
              fill={`url(#wanikani-status-liquid-${group})`}
              data-testid={`${group}-layer`}
            />
          )}
        </SvgTooltip>
      ))}
      <g clipPath={`url(#${liquidClipId})`} pointerEvents="none">
        {bubbles.map((bubble, bubbleIndex) => (
          <g
            key={bubbleIndex}
            className="bubble-drift"
            style={
              {
                '--drift': `${bubble.drift}px`,
                animationDuration: `${bubble.duration / 2}s`,
                animationDelay: `${bubble.delay}s`,
              } as CSSProperties
            }
          >
            <circle
              className="bubble-rise"
              cx={bubble.x}
              cy={bubble.y}
              r={bubble.r}
              fill="white"
              fillOpacity={0.35}
              stroke="white"
              strokeOpacity={0.8}
              strokeWidth={0.6}
              style={
                {
                  '--rise': `${bubble.rise}px`,
                  animationDuration: `${bubble.duration}s`,
                  animationDelay: `${bubble.delay}s`,
                } as CSSProperties
              }
            />
          </g>
        ))}
      </g>
    </VialGlass>
  );
}
