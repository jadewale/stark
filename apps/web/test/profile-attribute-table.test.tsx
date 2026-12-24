import { ATTRIBUTE_CATEGORIES, type PlayerProfile } from '@stark/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ProfileAttributeTable } from '@/components/profile/profile-attribute-table';

function makeProfile(): PlayerProfile {
  return {
    id: 'player-1',
    name: 'Alex Morgan',
    image: null,
    overall: 4.2,
    isMe: false,
    categories: ATTRIBUTE_CATEGORIES.map((cat) => ({
      key: cat.key,
      label: cat.label,
      average: cat.key === 'pace' ? 4.5 : null,
      attributes: cat.attributes.map((attr) =>
        attr.key === 'pace.acceleration'
          ? {
              key: attr.key,
              label: attr.label,
              average: 4.5,
              count: 4,
              myRating: { id: 'r-1', stars: 5, note: 'Explosive first step.' },
            }
          : {
              key: attr.key,
              label: attr.label,
              average: null,
              count: 0,
              myRating: null,
            },
      ),
    })),
  };
}

describe('ProfileAttributeTable', () => {
  it('renders every category and attribute from ATTRIBUTE_CATEGORIES', () => {
    const profile = makeProfile();
    const { container } = render(
      <ProfileAttributeTable
        profile={profile}
        onQuickRate={vi.fn()}
        onQuickRemove={vi.fn()}
        onSelectAttribute={vi.fn()}
      />,
    );

    for (const category of ATTRIBUTE_CATEGORIES) {
      const section = container.querySelector(`[data-category="${category.key}"]`);
      expect(section).not.toBeNull();
      expect(
        within(section as HTMLElement).getByRole('heading', { name: category.label }),
      ).toBeInTheDocument();

      for (const attr of category.attributes) {
        const row = container.querySelector(`tr[data-attribute="${attr.key}"]`);
        expect(row).not.toBeNull();
        expect(within(row as HTMLElement).getByText(attr.label)).toBeInTheDocument();
      }
    }
  });

  it('displays averages, rating counts, and notes, and wires row click, star click, and remove', async () => {
    const profile = makeProfile();
    const onQuickRate = vi.fn();
    const onQuickRemove = vi.fn();
    const onSelectAttribute = vi.fn();

    const { container } = render(
      <ProfileAttributeTable
        profile={profile}
        onQuickRate={onQuickRate}
        onQuickRemove={onQuickRemove}
        onSelectAttribute={onSelectAttribute}
      />,
    );

    const accelRow = container.querySelector('tr[data-attribute="pace.acceleration"]') as HTMLElement;
    expect(within(accelRow).getByText('4.5')).toBeInTheDocument();
    expect(within(accelRow).getByText('(4)')).toBeInTheDocument();
    expect(within(accelRow).getByText('Explosive first step.')).toBeInTheDocument();

    // Clicking a star triggers onQuickRate without opening the row detail modal
    await userEvent.click(within(accelRow).getByRole('radio', { name: '3 stars' }));
    expect(onQuickRate).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'pace.acceleration' }),
      3,
    );
    expect(onSelectAttribute).not.toHaveBeenCalled();

    // Clicking remove triggers onQuickRemove without opening the row detail modal
    await userEvent.click(
      within(accelRow).getByRole('button', { name: 'Remove your rating for Acceleration' }),
    );
    expect(onQuickRemove).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'pace.acceleration' }),
    );
    expect(onSelectAttribute).not.toHaveBeenCalled();

    // Clicking the attribute label opens the row detail modal
    await userEvent.click(within(accelRow).getByRole('button', { name: 'Acceleration' }));
    expect(onSelectAttribute).toHaveBeenCalledWith(
      'Pace',
      expect.objectContaining({ key: 'pace.acceleration' }),
    );
  });
});
