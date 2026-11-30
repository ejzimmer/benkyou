import { describe, it, expect } from 'vitest';
import { createCloudShape } from './createCloudShape';

const width = 480;
const height = 260;

const isInsideBody = (body: [number, number][], x: number, y: number) =>
  body.reduce((inside, [x1, y1], index) => {
    const [x2, y2] = body[(index + 1) % body.length];
    const startIsBelow = y1 > y;
    const endIsBelow = y2 > y;
    const crosses =
      startIsBelow !== endIsBelow &&
      x < x1 + ((y - y1) / (y2 - y1)) * (x2 - x1);
    return crosses ? !inside : inside;
  }, false);

const findHoles = (cloudWidth: number, depth: number) => {
  const { body, puffs } = createCloudShape(cloudWidth, height);
  const isInside = (x: number, y: number) =>
    isInsideBody(body, x, y) ||
    puffs.some(([cx, cy, radius]) => Math.hypot(x - cx, y - cy) <= radius);

  const key = (x: number, y: number) => `${x},${y}`;
  const outside = new Set<string>();
  const queue: [number, number][] = [];
  const visit = (x: number, y: number) => {
    if (x < 0 || x > cloudWidth || y < 0 || y > depth) return;
    if (outside.has(key(x, y)) || isInside(x, y)) return;
    outside.add(key(x, y));
    queue.push([x, y]);
  };

  for (let x = 0; x <= cloudWidth; x++) visit(x, 0);
  for (let y = 0; y <= depth; y++) {
    visit(0, y);
    visit(cloudWidth, y);
  }
  while (queue.length) {
    const [x, y] = queue.pop()!;
    visit(x + 1, y);
    visit(x - 1, y);
    visit(x, y + 1);
    visit(x, y - 1);
  }

  const holes: [number, number][] = [];
  for (let x = 0; x <= cloudWidth; x++) {
    for (let y = 0; y <= depth; y++) {
      if (!outside.has(key(x, y)) && !isInside(x, y)) holes.push([x, y]);
    }
  }
  return holes;
};

describe('createCloudShape', () => {
  describe.each([480, 640])('the top of a %ipx cloud', (cloudWidth) => {
    it('has no holes in it', () => {
      expect(findHoles(cloudWidth, 100)).toEqual([]);
    });
  });

  describe('the bottom', () => {
    it('has no puffs hanging below the box', () => {
      const { puffs } = createCloudShape(width, height);
      const lowest = Math.max(...puffs.map(([, cy, radius]) => cy + radius));

      expect(lowest).toBe(height);
    });
  });
});
