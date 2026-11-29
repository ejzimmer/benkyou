import { ReactNode } from 'react';
import { Gem } from './Gem';
import { EMPTY_GEM_COLOUR, GEM_COLOURS } from './gemColours';
import { formatPoints, getHexVertices } from './gemGeometry';
import { SubjectType } from './types';
import { drawTube } from './vialGeometry';

export const VIAL_WIDTH = 52;
export const VIAL_HEIGHT = 366;
const TUBE_TOP = 40;
const TUBE_BOTTOM = VIAL_HEIGHT - 4;
const GLASS_THICKNESS = 3;
export const LIQUID_TOP = TUBE_TOP + 2;
export const LIQUID_BOTTOM = TUBE_BOTTOM - GLASS_THICKNESS;

type VialGlassProps = {
  type: SubjectType;
  label: string;
  isBusy?: boolean;
  children: ReactNode;
};

export function VialGlass({
  type,
  label,
  isBusy = false,
  children,
}: VialGlassProps) {
  const colour = GEM_COLOURS[type].base;
  const tube = drawTube(6, VIAL_WIDTH - 6, TUBE_TOP, TUBE_BOTTOM);
  const innerClipId = `wanikani-status-vial-${type}`;

  return (
    <svg
      className="srs-vial"
      viewBox={`0 0 ${VIAL_WIDTH} ${VIAL_HEIGHT}`}
      width={VIAL_WIDTH}
      height={VIAL_HEIGHT}
      role="img"
      aria-label={label}
      aria-busy={isBusy || undefined}
    >
      <defs>
        <clipPath id={innerClipId}>
          <path
            d={drawTube(
              6 + GLASS_THICKNESS,
              VIAL_WIDTH - 6 - GLASS_THICKNESS,
              TUBE_TOP,
              TUBE_BOTTOM,
            )}
          />
        </clipPath>
      </defs>
      <polygon
        points={formatPoints(getHexVertices(VIAL_WIDTH / 2, 13, 12))}
        fill="url(#wanikani-status-gold)"
      />
      <Gem
        type={type}
        cx={VIAL_WIDTH / 2}
        cy={13}
        r={10}
        percent={100}
        hasSparkle
      />
      <rect
        x="10"
        y="28"
        width={VIAL_WIDTH - 20}
        height="10"
        rx="2"
        fill="url(#wanikani-status-gold)"
      />
      <rect
        x="7"
        y="36"
        width={VIAL_WIDTH - 14}
        height="5"
        rx="2"
        fill="url(#wanikani-status-gold)"
      />
      <path d={tube} fill={EMPTY_GEM_COLOUR} fillOpacity={0.5} />
      <path
        d={tube}
        fill={colour}
        fillOpacity={0.12}
        stroke={colour}
        strokeOpacity={0.6}
        strokeWidth={1.5}
      />
      <g clipPath={`url(#${innerClipId})`}>{children}</g>
      <rect
        x="11"
        y="46"
        width="4"
        height={TUBE_BOTTOM - 76}
        rx="2"
        fill="white"
        fillOpacity={0.45}
        pointerEvents="none"
      />
      <rect
        x="17"
        y="46"
        width="1.5"
        height={TUBE_BOTTOM - 76}
        rx="0.75"
        fill="white"
        fillOpacity={0.3}
        pointerEvents="none"
      />
    </svg>
  );
}
