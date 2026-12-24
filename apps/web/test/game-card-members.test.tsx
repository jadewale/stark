import type { GameView } from '@stark/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GameCard } from '@/components/games/game-card';

const sampleGame: GameView = {
  id: 'game-1',
  name: 'Floodlight 5s',
  format: 'five_a_side',
  maxSquadSize: 5,
  startsAt: '2026-12-26T19:00:00.000Z',
  endsAt: '2026-12-26T20:00:00.000Z',
  myTeamId: null,
  teams: [
    {
      id: 'team-1',
      name: 'Emerald XI',
      jerseyColor: 'green',
      memberCount: 2,
      members: [
        {
          id: 'player-1',
          name: 'Alex Morgan',
          image: 'https://example.com/alex.jpg',
        },
        {
          id: 'player-2',
          name: 'Marcus Cole',
          image: null,
        },
      ],
    },
  ],
};

describe('GameCard team member list', () => {
  it('renders player avatars with initials fallback and links to /players/[id]', () => {
    render(
      <GameCard
        game={sampleGame}
        pendingTeamId={null}
        leaving={false}
        onJoin={vi.fn()}
        onLeave={vi.fn()}
      />,
    );

    const alexLink = screen.getByRole('link', { name: /Alex Morgan/i });
    expect(alexLink).toHaveAttribute('href', '/players/player-1');
    expect(screen.getByAltText('Alex Morgan')).toHaveAttribute(
      'src',
      'https://example.com/alex.jpg',
    );

    const marcusLink = screen.getByRole('link', { name: /Marcus Cole/i });
    expect(marcusLink).toHaveAttribute('href', '/players/player-2');
    expect(screen.getByRole('img', { name: 'Marcus Cole' })).toHaveTextContent('MC');
  });
});
