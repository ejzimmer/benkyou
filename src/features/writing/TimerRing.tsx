const RADIUS = 19;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

type TimerRingProps = {
  /** How much of the ring to draw, from 0 to 1. */
  filled: number;
};

export function TimerRing({ filled }: TimerRingProps) {
  return (
    <svg className="timer-ring" viewBox="0 0 44 44" aria-hidden="true">
      <circle className="timer-ring-track" cx="22" cy="22" r={RADIUS} />
      {filled > 0 && (
        <circle
          className="timer-ring-fill"
          cx="22"
          cy="22"
          r={RADIUS}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - filled)}
        />
      )}
    </svg>
  );
}
