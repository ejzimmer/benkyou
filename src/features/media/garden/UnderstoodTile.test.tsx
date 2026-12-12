import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { UnderstoodTile } from './UnderstoodTile';

describe('UnderstoodTile', () => {
  it('shows how much was understood', () => {
    render(<UnderstoodTile mediaType="book" defaultValue={70} />);

    expect(screen.getByRole('status')).toHaveTextContent('70%');
  });

  it('shows an earlier value to the nearest 5', () => {
    render(<UnderstoodTile mediaType="book" defaultValue={63} />);

    expect(screen.getByRole('slider', { name: 'Understood' })).toHaveValue(
      '65',
    );
    expect(screen.getByRole('status')).toHaveTextContent('65%');
  });

  it('shows the new amount after moving the slider', () => {
    render(<UnderstoodTile mediaType="book" />);

    fireEvent.change(screen.getByRole('slider', { name: 'Understood' }), {
      target: { value: '45' },
    });

    expect(screen.getByRole('status')).toHaveTextContent('45%');
  });
});
