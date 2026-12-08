export function logCardSync(
  message: string,
  details?: Record<string, unknown>,
): void {
  console.info(`[card sync] ${message}`, details ?? '');
}
