import { describe, expect, it } from 'vitest';
import { formatBuildLabel } from './buildInfo';
import { formatDateTimeJa } from './formatDate';

describe('formatBuildLabel', () => {
  it("returns a label that isn't a date, like 'dev', as it is", () => {
    expect(formatBuildLabel('dev')).toBe('dev');
  });

  it('formats an ISO build time as a local date and time', () => {
    const iso = '2026-06-29T01:38:36.000Z';

    expect(formatBuildLabel(iso)).toBe(
      formatDateTimeJa(Temporal.Instant.from(iso).epochMilliseconds),
    );
  });
});
