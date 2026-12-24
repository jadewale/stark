import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UnsubscribedView } from '@/components/notifications/unsubscribed-view';

describe('UnsubscribedView', () => {
  it('confirms the unsubscribe and links back to games', () => {
    render(<UnsubscribedView invalid={false} />);
    expect(screen.getByText('You’re unsubscribed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to games' })).toHaveAttribute('href', '/games');
  });

  it('explains a broken link', () => {
    render(<UnsubscribedView invalid />);
    expect(screen.getByText('This link didn’t work')).toBeInTheDocument();
    expect(screen.queryByText('You’re unsubscribed')).not.toBeInTheDocument();
  });
});
