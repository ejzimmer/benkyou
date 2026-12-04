export function createId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Temporal.Now.instant().epochMilliseconds.toString(36)}-${Math.random().toString(36).slice(2)}`;
}
