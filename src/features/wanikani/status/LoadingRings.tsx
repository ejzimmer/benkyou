import './LoadingRings.css';
import { GEM_COLOURS, getGemName } from './gemColours';
import {
  calculateRingDash,
  KANJI_RING,
  RADICAL_RING,
  RINGS_SIZE,
} from './ringGeometry';

const CENTRE = RINGS_SIZE / 2;
const ARC_FRACTION = 0.2;
const RINGS = [
  { type: 'kanji', ...KANJI_RING },
  { type: 'radical', ...RADICAL_RING },
] as const;

export function LoadingRings() {
  return (
    <svg
      className="level-rings loading"
      viewBox={`0 0 ${RINGS_SIZE} ${RINGS_SIZE}`}
      width={RINGS_SIZE}
      height={RINGS_SIZE}
      aria-hidden="true"
    >
      {RINGS.map(({ type, r, width }) => (
        <g key={type} className={`loading-ring ${type}`}>
          <circle
            cx={CENTRE}
            cy={CENTRE}
            r={r}
            stroke={GEM_COLOURS[type].base}
            strokeOpacity={0.18}
            strokeWidth={width}
            fill="none"
          />
          <circle
            className="loading-arc"
            cx={CENTRE}
            cy={CENTRE}
            r={r}
            stroke={`url(#gem-${getGemName(type)})`}
            strokeOpacity={0.6}
            strokeWidth={width}
            strokeLinecap="round"
            strokeDasharray={calculateRingDash(r, ARC_FRACTION)}
            fill="none"
          />
        </g>
      ))}
    </svg>
  );
}
