import { describe, it, expect } from 'vitest';
import { calculateGemShape } from './gemGeometry';

function parsePoints(points: string) {
  return points.split(' ').map((point) => point.split(',').map(Number));
}

describe('calculateGemShape', () => {
  describe('at 0%', () => {
    const shape = calculateGemShape(0, 0, 10, 0);

    it('has no fill', () => {
      expect(shape.isEmpty).toBe(true);
      expect(shape.fill).toBe('');
    });
  });

  describe('at 50%', () => {
    const shape = calculateGemShape(0, 0, 10, 50);

    it('fills the bottom half of the gem', () => {
      const ys = parsePoints(shape.fill).map(([, y]) => y);
      expect(Math.min(...ys)).toBe(0);
      expect(Math.max(...ys)).toBe(10);
    });
  });

  describe('at 100%', () => {
    const shape = calculateGemShape(0, 0, 10, 100);

    it('fills the whole gem', () => {
      expect(shape.fill).toBe(shape.outline);
    });
  });
});
