function toLocalDateTime(epochMs: number) {
  return Temporal.Instant.fromEpochMilliseconds(epochMs).toZonedDateTimeISO(
    Temporal.Now.timeZoneId(),
  );
}

/** yyyy年M月d日 — conventional Japanese date. Month/day aren't zero-padded;
 *  the 年/月/日 separators already make the numbers unambiguous. */
export function formatDateJa(epochMs: number): string {
  const { year, month, day } = toLocalDateTime(epochMs);
  return `${year}年${month}月${day}日`;
}

/** yyyy年M月d日 HH:mm */
export function formatDateTimeJa(epochMs: number | undefined): string {
  if (epochMs == null) return '—';
  const { hour, minute } = toLocalDateTime(epochMs);
  const hours = String(hour).padStart(2, '0');
  const minutes = String(minute).padStart(2, '0');
  return `${formatDateJa(epochMs)} ${hours}:${minutes}`;
}
