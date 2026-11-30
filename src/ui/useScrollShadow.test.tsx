import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { useScrollShadow } from './useScrollShadow';

function TestBox() {
  const ref = useScrollShadow<HTMLDivElement>();
  return (
    <div ref={ref} data-testid="box">
      <div data-testid="disclosure" className="closed">
        content
      </div>
    </div>
  );
}

// Renders a placeholder first and the ref'd element only after a click,
// without remounting, like the review page does while its queue loads.
function LoadsThenShowsBox() {
  const [loaded, setLoaded] = useState(false);
  const ref = useScrollShadow<HTMLDivElement>();
  if (!loaded) {
    return (
      <button type="button" onClick={() => setLoaded(true)}>
        finish loading
      </button>
    );
  }
  return (
    <div ref={ref} data-testid="box">
      content
    </div>
  );
}

function mockScrollMetrics(
  el: HTMLElement,
  metrics: Partial<
    Record<
      | 'scrollTop'
      | 'scrollHeight'
      | 'clientHeight'
      | 'scrollLeft'
      | 'scrollWidth'
      | 'clientWidth',
      number
    >
  >,
) {
  for (const [key, value] of Object.entries(metrics)) {
    Object.defineProperty(el, key, { configurable: true, value });
  }
  el.dispatchEvent(new Event('scroll'));
}

/** Which edges of `el` currently show an inset scroll shadow. */
function shadowedEdges(el: HTMLElement): string[] {
  const edges = [];
  for (const shadow of el.style.boxShadow.split(/,(?![^(]*\))/)) {
    const match = shadow.trim().match(/^inset (-?[\d.]+)(?:px)? (-?[\d.]+)/);
    if (!match) continue;
    const [x, y] = [Number(match[1]), Number(match[2])];
    if (y > 0) edges.push('top');
    if (y < 0) edges.push('bottom');
    if (x > 0) edges.push('left');
    if (x < 0) edges.push('right');
  }
  return edges.sort();
}

function makeScrollable(el: HTMLElement) {
  Object.defineProperty(el, 'scrollTop', { configurable: true, value: 0 });
  Object.defineProperty(el, 'scrollHeight', { configurable: true, value: 300 });
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: 100 });
}

describe('useScrollShadow', () => {
  describe('on scroll', () => {
    it("shows no shadow when the content doesn't overflow", () => {
      const { getByTestId } = render(<TestBox />);
      const box = getByTestId('box');
      mockScrollMetrics(box, {
        scrollTop: 0,
        scrollHeight: 100,
        clientHeight: 100,
      });
      expect(shadowedEdges(box)).toEqual([]);
    });

    it('shows only a bottom shadow at the top of scrollable content', () => {
      const { getByTestId } = render(<TestBox />);
      const box = getByTestId('box');
      mockScrollMetrics(box, {
        scrollTop: 0,
        scrollHeight: 300,
        clientHeight: 100,
      });
      expect(shadowedEdges(box)).toEqual(['bottom']);
    });

    it('shows top and bottom shadows part way through', () => {
      const { getByTestId } = render(<TestBox />);
      const box = getByTestId('box');
      mockScrollMetrics(box, {
        scrollTop: 100,
        scrollHeight: 300,
        clientHeight: 100,
      });
      expect(shadowedEdges(box)).toEqual(['bottom', 'top']);
    });

    it('shows only a top shadow at the bottom of scrollable content', () => {
      const { getByTestId } = render(<TestBox />);
      const box = getByTestId('box');
      mockScrollMetrics(box, {
        scrollTop: 200,
        scrollHeight: 300,
        clientHeight: 100,
      });
      expect(shadowedEdges(box)).toEqual(['top']);
    });

    it('shows a horizontal shadow independently of vertical state', () => {
      const { getByTestId } = render(<TestBox />);
      const box = getByTestId('box');
      mockScrollMetrics(box, {
        scrollTop: 0,
        scrollHeight: 100,
        clientHeight: 100,
        scrollLeft: 0,
        scrollWidth: 300,
        clientWidth: 100,
      });
      expect(shadowedEdges(box)).toEqual(['right']);
    });
  });

  describe('without a scroll event', () => {
    it("updates when a descendant's class changes", async () => {
      const { getByTestId } = render(<TestBox />);
      const box = getByTestId('box');
      makeScrollable(box);

      getByTestId('disclosure').className = 'open';

      await waitFor(() => expect(shadowedEdges(box)).toEqual(['bottom']));
    });

    it('updates when a CSS transition ends', async () => {
      const { getByTestId } = render(<TestBox />);
      const box = getByTestId('box');
      makeScrollable(box);

      box.dispatchEvent(new Event('transitionend', { bubbles: true }));

      await waitFor(() => expect(shadowedEdges(box)).toEqual(['bottom']));
    });
  });

  describe('when the element appears after the first render', () => {
    it('still shows the shadow', async () => {
      const { getByRole, getByTestId } = render(<LoadsThenShowsBox />);
      fireEvent.click(getByRole('button', { name: 'finish loading' }));

      const box = getByTestId('box');
      makeScrollable(box);
      box.dispatchEvent(new Event('scroll'));

      await waitFor(() => expect(shadowedEdges(box)).toEqual(['bottom']));
    });
  });
});
