import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { getStarFillState, StarRating } from '@/components/profile/star-rating';

describe('StarRating (display mode)', () => {
  it('renders full, half, and empty stars for average ratings with an accessible label', () => {
    const { container } = render(<StarRating value={3.5} readOnly />);

    const rating = screen.getByRole('img', { name: '3.5 out of 5 stars' });
    expect(rating).toBeInTheDocument();

    const fills = Array.from(container.querySelectorAll('[data-star-fill]')).map((el) =>
      el.getAttribute('data-star-fill'),
    );
    expect(fills).toEqual(['full', 'full', 'full', 'half', 'empty']);
  });

  it('rounds decimal averages to the nearest half star', () => {
    expect([1, 2, 3, 4, 5].map((i) => getStarFillState(3.74, i))).toEqual([
      'full',
      'full',
      'full',
      'half',
      'empty',
    ]);
    expect([1, 2, 3, 4, 5].map((i) => getStarFillState(3.75, i))).toEqual([
      'full',
      'full',
      'full',
      'full',
      'empty',
    ]);
  });

  it('renders all empty stars and a fallback label when unrated', () => {
    const { container } = render(<StarRating value={null} readOnly />);

    expect(screen.getByRole('img', { name: 'Not rated yet' })).toBeInTheDocument();
    const fills = Array.from(container.querySelectorAll('[data-star-fill]')).map((el) =>
      el.getAttribute('data-star-fill'),
    );
    expect(fills).toEqual(['empty', 'empty', 'empty', 'empty', 'empty']);
  });
});

describe('StarRating (input mode)', () => {
  it('renders an accessible radiogroup and emits the clicked star value', async () => {
    const onChange = vi.fn();
    render(<StarRating value={2} onChange={onChange} ariaLabel="Acceleration rating" />);

    expect(screen.getByRole('radiogroup', { name: 'Acceleration rating' })).toBeInTheDocument();

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(5);
    expect(radios[1]).toHaveAttribute('aria-checked', 'true');
    expect(radios[1]).toHaveAttribute('tabindex', '0');
    expect(radios[0]).toHaveAttribute('tabindex', '-1');

    await userEvent.click(screen.getByRole('radio', { name: '4 stars' }));
    expect(onChange).toHaveBeenCalledWith(4);
  });

  it('supports keyboard navigation with Arrow, Home, and End keys', () => {
    const onChange = vi.fn();
    render(<StarRating value={3} onChange={onChange} ariaLabel="Finishing rating" />);

    const threeStars = screen.getByRole('radio', { name: '3 stars' });
    threeStars.focus();

    fireEvent.keyDown(threeStars, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(4);

    fireEvent.keyDown(threeStars, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(2);

    fireEvent.keyDown(threeStars, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith(1);

    fireEvent.keyDown(threeStars, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith(5);
  });

  it('disables all star buttons when disabled is true', async () => {
    const onChange = vi.fn();
    render(<StarRating value={2} onChange={onChange} disabled ariaLabel="Shot power rating" />);

    const fourStars = screen.getByRole('radio', { name: '4 stars' });
    expect(fourStars).toBeDisabled();
    await userEvent.click(fourStars);
    expect(onChange).not.toHaveBeenCalled();
  });
});
