import { CSSProperties, useState } from 'react';
import { MediaTypeIcon } from './MediaTypeIcon';
import { MediaType } from './types';
import { Tooltip } from '../../../journal/controls/Tooltip';

const STEP = 5;

type UnderstoodTileProps = {
  mediaType: MediaType;
  defaultValue?: number;
};

const roundToStep = (value: number) => Math.round(value / STEP) * STEP;

export function UnderstoodTile({
  mediaType,
  defaultValue,
}: UnderstoodTileProps) {
  const [value, setValue] = useState(
    defaultValue === undefined ? undefined : roundToStep(defaultValue),
  );

  return (
    <div className={`progress-tile understood-tile ${mediaType}`}>
      <Tooltip label="Understood" position="top">
        {(triggerProps) => (
          <span {...triggerProps} className="flower-icon">
            <MediaTypeIcon type={mediaType} width="44px" />
          </span>
        )}
      </Tooltip>
      <div className="understood-slider">
        <input
          type="range"
          name={value === undefined ? undefined : 'understood'}
          aria-label="Understood"
          min={0}
          max={100}
          step={STEP}
          value={value ?? 0}
          onChange={(event) => setValue(Number(event.target.value))}
          style={{ '--understood': (value ?? 0) / 100 } as CSSProperties}
        />
        <output className="understood-value">
          {value !== undefined && `${value}%`}
        </output>
      </div>
    </div>
  );
}
