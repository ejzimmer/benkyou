import { describe, it, expect } from 'vitest';
import { growShoots } from './growShoots';
import { EdgeSample } from './treeGeometry';
import { GrownShape } from './treeGrowth';
import { ShootStyle } from './treeSpecies';

const style: ShootStyle = {
  spacing: 20,
  length: [10, 10],
  splay: 45,
  bendToward: 90,
  bend: 0,
  widths: [2, 1],
  leafGap: 4,
  leafSplay: 30,
  tuft: [0],
};

const createBranch = (key: string, amount: number): GrownShape => ({
  key,
  amount,
  growth: { type: 'branch', level: 0, start: 0, end: 1 },
  edges: Array.from({ length: 11 }, (_, index): EdgeSample => ({
    at: index / 10,
    left: { x: index * 10, y: 2 },
    right: { x: index * 10, y: -2 },
  })),
});

const findBase = ({ edges }: { edges: EdgeSample[] }) => ({
  x: (edges[0].left.x + edges[0].right.x) / 2,
  y: (edges[0].left.y + edges[0].right.y) / 2,
});

describe('growShoots', () => {
  describe('on a half grown branch', () => {
    it('only grows shoots on the read half', () => {
      const shoots = growShoots(createBranch('vol1-twig-0', 0.5), style);

      expect(shoots.length).toBeGreaterThan(0);
      for (const shoot of shoots) expect(findBase(shoot).x).toBeLessThan(50);
    });
  });

  describe('when the branch grows further', () => {
    it('keeps the shoots it already had', () => {
      const shorter = growShoots(createBranch('vol1-twig-0', 0.5), style);
      const longer = growShoots(createBranch('vol1-twig-0', 1), style);

      expect(longer).toEqual(expect.arrayContaining(shorter));
    });
  });
});
