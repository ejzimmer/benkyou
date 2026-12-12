export function formatWritingDate(date: Temporal.PlainDate): string {
  const weekday = date.toLocaleString('ja-JP', { weekday: 'short' });
  return `${date.month}月${date.day}日（${weekday}）`;
}
