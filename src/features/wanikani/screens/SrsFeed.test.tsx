import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FeedEntry } from '../review/getFeedEntry';
import { SrsFeed } from './SrsFeed';

const burnedEntry: FeedEntry = {
  id: 7,
  characters: '火',
  isUp: true,
  stageName: 'Burned',
  isBurned: true,
};

describe('SrsFeed', () => {
  describe('with a burned item', () => {
    it('removes the item when its own fade ends', () => {
      const onFaded = vi.fn();
      render(<SrsFeed entries={[burnedEntry]} onFaded={onFaded} />);

      fireEvent.animationEnd(screen.getByRole('listitem'));

      expect(onFaded).toHaveBeenCalledWith(7);
    });

    it('keeps the item when its fireworks finish', () => {
      const onFaded = vi.fn();
      render(<SrsFeed entries={[burnedEntry]} onFaded={onFaded} />);
      const fireworks = screen
        .getByRole('listitem')
        .querySelector('.burn-fireworks svg');

      fireEvent.animationEnd(fireworks!);

      expect(onFaded).not.toHaveBeenCalled();
    });
  });
});
