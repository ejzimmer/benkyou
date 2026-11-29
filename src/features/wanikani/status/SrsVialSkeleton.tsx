import './SrsVialSkeleton.css';
import { CSSProperties } from 'react';
import { SUBJECT_TYPE_LABELS } from './subjectTypeLabels';
import { SubjectType } from './types';
import { LIQUID_BOTTOM, LIQUID_TOP, VIAL_WIDTH, VialGlass } from './VialGlass';

const GLOW_HEIGHT = 60;

type SrsVialSkeletonProps = {
  type: SubjectType;
  index: number;
};

export function SrsVialSkeleton({ type, index }: SrsVialSkeletonProps) {
  return (
    <VialGlass type={type} label={SUBJECT_TYPE_LABELS[type]} isBusy>
      <linearGradient
        id={`wanikani-status-vial-glow-${type}`}
        x1="0"
        y1="0"
        x2="0"
        y2="1"
      >
        <stop offset="0" stopColor="white" stopOpacity={0} />
        <stop offset="0.5" stopColor="white" stopOpacity={0.6} />
        <stop offset="1" stopColor="white" stopOpacity={0} />
      </linearGradient>
      <rect
        className="vial-glow"
        x="0"
        y={LIQUID_BOTTOM}
        width={VIAL_WIDTH}
        height={GLOW_HEIGHT}
        fill={`url(#wanikani-status-vial-glow-${type})`}
        style={
          {
            '--rise': `${LIQUID_TOP - LIQUID_BOTTOM - GLOW_HEIGHT}px`,
            animationDelay: `${index * 0.3}s`,
          } as CSSProperties
        }
      />
    </VialGlass>
  );
}
