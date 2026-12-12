import { useId } from 'react';
import type { WritingEntry } from '../../domain/writing';
import { findStampShade } from '../../domain/writing';
import { describeWritingDay } from './describeWritingDay';
import { useHoverOrLongPress } from './useHoverOrLongPress';
import { useWritingPiece } from './useWritingPiece';
import './WritingTimeRibbon.css';

type WritingTimeRibbonProps = {
  date: Temporal.PlainDate;
};

export function WritingTimeRibbon({ date }: WritingTimeRibbonProps) {
  const piece = useWritingPiece(date);
  const tooltip = useHoverOrLongPress();
  const tooltipId = useId();
  if (piece.length < 2) return null;

  const totalMinutes = countTotalMinutes(piece);

  return (
    <div className="writing-time-ribbon">
      <ol
        aria-label="Time on this piece"
        aria-describedby={tooltipId}
        {...tooltip.handlers}
      >
        {piece.map((day) => (
          <li
            key={day.date.toString()}
            data-shade={findStampShade(day)}
            style={{ flexGrow: Math.max(day.secondsWritten, 60) }}
            title={describeWritingDay(day.date, day)}
            aria-label={describeWritingDay(day.date, day)}
          />
        ))}
      </ol>
      <span
        id={tooltipId}
        role="tooltip"
        className="writing-time-ribbon-tooltip"
        data-shown={tooltip.isShown}
      >
        Total {totalMinutes} min
      </span>
    </div>
  );
}

function countTotalMinutes(piece: WritingEntry[]): number {
  const totalSeconds = piece.reduce(
    (total, day) => total + day.secondsWritten,
    0,
  );
  return Math.round(totalSeconds / 60);
}
