import { useCallback, useEffect, useRef, useState } from 'react';
import { addWritingSeconds } from '../../services/writing';

export type WritingTimerStatus = 'idle' | 'running' | 'paused' | 'finished';

/** A session's length, or `null` for no limit. */
export type WritingTimerLength = Temporal.Duration | null;

export type WritingTimer = {
  status: WritingTimerStatus;
  length: WritingTimerLength;
  elapsed: Temporal.Duration;
  start: (length: WritingTimerLength) => void;
  pause: () => void;
  resume: () => void;
};

const TICK_MS = 1000;
const SAVE_EVERY_MS = 30_000;

function measureMillisecondsSince(instant: Temporal.Instant): number {
  return instant.until(Temporal.Now.instant()).total('milliseconds');
}

/** Times a writing session, counting only while it runs, and adds the time
 *  to `date`'s entry on pause, on finishing, every 30 seconds, when the page
 *  is hidden and when the timer goes away. Elapsed time comes from the clock,
 *  not from counting ticks, so a throttled background tab still counts.
 *  `onTimeUp` is called when a session with a time limit runs to its end. */
export function useWritingTimer(
  date: Temporal.PlainDate,
  onTimeUp: () => void,
): WritingTimer {
  const [status, setStatus] = useState<WritingTimerStatus>('idle');
  const [length, setLength] = useState<WritingTimerLength>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const runningSince = useRef<Temporal.Instant | null>(null);
  const msBeforeRun = useRef(0);
  const savedMs = useRef(0);
  const latestOnTimeUp = useRef(onTimeUp);

  useEffect(() => {
    latestOnTimeUp.current = onTimeUp;
  }, [onTimeUp]);

  const measureElapsedMs = useCallback(
    () =>
      msBeforeRun.current +
      (runningSince.current
        ? measureMillisecondsSince(runningSince.current)
        : 0),
    [],
  );

  const saveUnsavedSeconds = useCallback(() => {
    const unsavedSeconds = Math.floor(
      (measureElapsedMs() - savedMs.current) / 1000,
    );
    if (unsavedSeconds <= 0) return;
    savedMs.current += unsavedSeconds * 1000;
    void addWritingSeconds(date, unsavedSeconds);
  }, [date, measureElapsedMs]);

  const stopRunning = useCallback(() => {
    msBeforeRun.current = measureElapsedMs();
    runningSince.current = null;
    setElapsedMs(msBeforeRun.current);
    saveUnsavedSeconds();
  }, [measureElapsedMs, saveUnsavedSeconds]);

  const start = useCallback(
    (newLength: WritingTimerLength) => {
      saveUnsavedSeconds();
      msBeforeRun.current = 0;
      savedMs.current = 0;
      runningSince.current = Temporal.Now.instant();
      setElapsedMs(0);
      setLength(newLength);
      setStatus('running');
    },
    [saveUnsavedSeconds],
  );

  const pause = useCallback(() => {
    stopRunning();
    setStatus('paused');
  }, [stopRunning]);

  const resume = useCallback(() => {
    runningSince.current = Temporal.Now.instant();
    setStatus('running');
  }, []);

  useEffect(() => {
    if (status !== 'running') return;
    const lengthMs = length?.total('milliseconds') ?? Infinity;

    function tick() {
      const nowElapsedMs = measureElapsedMs();
      if (nowElapsedMs >= lengthMs) {
        clearInterval(interval);
        msBeforeRun.current = lengthMs;
        runningSince.current = null;
        setElapsedMs(lengthMs);
        saveUnsavedSeconds();
        setStatus('finished');
        latestOnTimeUp.current();
        return;
      }
      setElapsedMs(nowElapsedMs);
      if (nowElapsedMs - savedMs.current >= SAVE_EVERY_MS) {
        saveUnsavedSeconds();
      }
    }

    const interval = setInterval(tick, TICK_MS);
    return () => clearInterval(interval);
  }, [status, length, measureElapsedMs, saveUnsavedSeconds]);

  useEffect(() => {
    function saveWhenHidden() {
      if (document.visibilityState === 'hidden') saveUnsavedSeconds();
    }
    document.addEventListener('visibilitychange', saveWhenHidden);
    return () => {
      document.removeEventListener('visibilitychange', saveWhenHidden);
      saveUnsavedSeconds();
    };
  }, [saveUnsavedSeconds]);

  return {
    status,
    length,
    elapsed: Temporal.Duration.from({
      milliseconds: Math.floor(elapsedMs),
    }).round({
      largestUnit: 'hours',
      smallestUnit: 'seconds',
      roundingMode: 'trunc',
    }),
    start,
    pause,
    resume,
  };
}
