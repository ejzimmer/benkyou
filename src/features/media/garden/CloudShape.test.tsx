import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { CloudShape } from './CloudShape';
import { createCloudShape } from './createCloudShape';

const findDrawnPuffs = (container: HTMLElement) =>
  [...container.querySelectorAll('circle')].map((circle) =>
    ['cx', 'cy', 'r'].map((name) => Number(circle.getAttribute(name))),
  );

describe('CloudShape', () => {
  describe('when it is first drawn before its frame has a size', () => {
    it('draws only the full-size puffs once the frame is measured', () => {
      const { container, rerender } = render(
        <CloudShape width={0} height={0} />,
      );

      rerender(<CloudShape width={480} height={330} />);

      expect(findDrawnPuffs(container)).toEqual(
        createCloudShape(480, 330).puffs,
      );
    });
  });
});
