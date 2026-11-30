import { describe, it, expect } from 'vitest';
import { calculateRingDash } from './ringGeometry';

describe('calculateRingDash', () => {
  it('draws the given fraction of the ring and leaves a gap for the rest', () => {
    const circumference = 2 * Math.PI * 10;

    expect(calculateRingDash(10, 0.25)).toBe(
      `${circumference / 4} ${circumference}`,
    );
  });
});
