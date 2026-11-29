import './LevelGemClusterSkeleton.css';
import { CSSProperties } from 'react';
import { Gem } from './Gem';
import {
  calculateClusterLayout,
  formatPoints,
  getHexVertices,
} from './gemGeometry';
import { SUBJECT_TYPES } from './types';

const SETTING_RADIUS = 16;
const layout = calculateClusterLayout(SETTING_RADIUS);

type LevelGemClusterSkeletonProps = { level: number };

export function LevelGemClusterSkeleton({
  level,
}: LevelGemClusterSkeletonProps) {
  return (
    <svg
      className="level-gem-cluster loading"
      viewBox={layout.viewBox}
      width={layout.width}
      height={layout.height}
      aria-hidden="true"
      style={{ '--level': level } as CSSProperties}
    >
      {SUBJECT_TYPES.map((type) => (
        <polygon
          key={type}
          points={formatPoints(
            getHexVertices(...layout.centres[type], layout.settingRadius),
          )}
          fill="url(#wanikani-status-grey)"
        />
      ))}
      {SUBJECT_TYPES.map((type) => (
        <Gem
          key={type}
          type={type}
          cx={layout.centres[type][0]}
          cy={layout.centres[type][1]}
          r={layout.gemRadius}
          percent={0}
          hasSparkle={false}
        />
      ))}
      <text
        x={layout.label.x}
        y={layout.label.y}
        textAnchor="end"
        dominantBaseline="central"
      >
        {level}
      </text>
    </svg>
  );
}
