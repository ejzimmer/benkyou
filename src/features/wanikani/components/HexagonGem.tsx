import './HexagonGem.css';
import { useId } from 'react';
import { buildHexagonPoints, formatPolygonPoints } from './buildHexagonPoints';

const OUTER_RADIUS = 50;
const TABLE_RADIUS = 30;

interface Props {
  gemType: 'radical' | 'kanji' | 'vocab' | 'empty';
  label: string | number;
  isShimmering?: boolean;
}

export function HexagonGem({ gemType, label, isShimmering = false }: Props) {
  const outer = buildHexagonPoints(OUTER_RADIUS);
  const table = buildHexagonPoints(TABLE_RADIUS);
  const isEmpty = gemType === 'empty';
  const shimmerId = `hexagon-gem-shimmer-${useId().replaceAll(/[^\w-]/gu, '')}`;

  return (
    <svg
      className="hexagon-gem"
      width="104"
      height="112"
      viewBox="-52 -56 104 112"
      aria-hidden="true"
    >
      <polygon
        points={formatPolygonPoints(outer)}
        fill={isEmpty ? 'var(--night)' : `url(#gem-${gemType})`}
        filter={isEmpty ? undefined : `url(#gem-glow-${gemType})`}
      />
      {isShimmering && (
        <>
          <defs>
            <clipPath id={`${shimmerId}-clip`}>
              <polygon points={formatPolygonPoints(outer)} />
            </clipPath>
            <linearGradient id={`${shimmerId}-light`}>
              <stop offset="0" stopColor="white" stopOpacity={0} />
              <stop offset="0.5" stopColor="white" stopOpacity={0.35} />
              <stop offset="1" stopColor="white" stopOpacity={0} />
            </linearGradient>
          </defs>
          <g clipPath={`url(#${shimmerId}-clip)`}>
            <rect
              className="shimmer"
              x="-40"
              y="-70"
              width="40"
              height="140"
              fill={`url(#${shimmerId}-light)`}
            />
          </g>
        </>
      )}
      <polygon
        points={formatPolygonPoints(table)}
        fill="none"
        stroke="white"
        strokeOpacity={0.45}
        strokeWidth={1.2}
      />
      {table.map((corner, index) => (
        <line
          key={`${corner.x},${corner.y}`}
          x1={corner.x}
          y1={corner.y}
          x2={outer[index].x}
          y2={outer[index].y}
          stroke="white"
          strokeOpacity={0.35}
        />
      ))}
      <text y="10" textAnchor="middle">
        {label}
      </text>
    </svg>
  );
}
