import { OUTLINE_WIDTH, TreeLayout } from './treeLayout';

export type SignpostPlacement = { side: 'left' | 'right'; offset: number };

const SIGN_HEIGHT = 80;
const MIN_OFFSET = 16;
const OVERLAP = 14;

export function findSignpostPlacement({
  shapes,
}: TreeLayout): SignpostPlacement {
  const nearGround = shapes
    .flatMap(({ edges }) => edges.flatMap(({ left, right }) => [left, right]))
    .filter(({ y }) => y > -SIGN_HEIGHT);
  const reachRight = Math.max(...nearGround.map(({ x }) => x)) + OUTLINE_WIDTH;
  const reachLeft = Math.max(...nearGround.map(({ x }) => -x)) + OUTLINE_WIDTH;
  const findOffset = (reach: number) => Math.max(MIN_OFFSET, reach - OVERLAP);

  return reachRight <= reachLeft
    ? { side: 'right', offset: findOffset(reachRight) }
    : { side: 'left', offset: findOffset(reachLeft) };
}
