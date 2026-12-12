export function formatTimerDuration(duration: Temporal.Duration): string {
  const balanced = duration.round({
    largestUnit: 'hours',
    smallestUnit: 'seconds',
    roundingMode: 'trunc',
  });
  const seconds = String(balanced.seconds).padStart(2, '0');
  if (balanced.hours === 0) return `${balanced.minutes}:${seconds}`;
  const minutes = String(balanced.minutes).padStart(2, '0');
  return `${balanced.hours}:${minutes}:${seconds}`;
}
