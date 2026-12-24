import type { GameView } from '@stark/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AddToCalendarMenu } from '@/components/games/add-to-calendar-menu';
import { GameCard } from '@/components/games/game-card';
import { googleCalendarUrl } from '@/lib/calendar';

function sampleGame(overrides: Partial<GameView> = {}): GameView {
  return {
    id: 'game-evening-clash',
    name: 'Evening Pitch Clash',
    format: 'five_a_side',
    maxSquadSize: 5,
    startsAt: '2026-12-25T19:00:00.000Z',
    endsAt: '2026-12-25T20:00:00.000Z',
    myTeamId: 'team-crimson',
    teams: [
      { id: 'team-gold', name: 'Gold Rovers', jerseyColor: 'yellow', memberCount: 5, members: [] },
      { id: 'team-crimson', name: 'Crimson Athletic', jerseyColor: 'red', memberCount: 4, members: [] },
    ],
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('AddToCalendarMenu', () => {
  it('hides when the player is not on a team', () => {
    render(<AddToCalendarMenu game={sampleGame({ myTeamId: null })} />);
    expect(screen.queryByRole('button', { name: 'Add to calendar' })).not.toBeInTheDocument();
  });

  it('opens Google Calendar in a new tab from the menu', async () => {
    const open = vi.fn();
    vi.stubGlobal('open', open);
    render(<AddToCalendarMenu game={sampleGame()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Add to calendar' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Google Calendar' }));

    expect(open).toHaveBeenCalledWith(
      googleCalendarUrl({
        game: sampleGame(),
        gamesUrl: new URL('/games', window.location.origin).toString(),
      }),
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('downloads a .ics file from the menu', async () => {
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:stark-calendar');
    const revokeObjectURL = vi.fn();
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    const click = vi.fn();
    const originalCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const element = originalCreate(tagName);
      if (tagName === 'a') {
        element.click = click;
      }
      return element;
    });

    render(<AddToCalendarMenu game={sampleGame()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add to calendar' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Download .ics' }));

    expect(createObjectURL).toHaveBeenCalledOnce();
    const blob = createObjectURL.mock.calls[0]?.[0];
    expect(blob).toBeInstanceOf(Blob);
    if (!(blob instanceof Blob)) throw new Error('expected an ICS blob');
    expect(blob.type).toBe('text/calendar;charset=utf-8');
    const ics = await blob.text();
    expect(ics).toContain('UID:game-game-evening-clash@stark');
    expect(ics).toContain('\r\n');
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:stark-calendar');
  });

  it('shows on the game card after the player is on a team', async () => {
    const game = sampleGame();
    const { rerender } = render(
      <GameCard
        game={{ ...game, myTeamId: null }}
        pendingTeamId={null}
        leaving={false}
        onJoin={vi.fn()}
        onLeave={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Add to calendar' })).not.toBeInTheDocument();

    rerender(
      <GameCard game={game} pendingTeamId={null} leaving={false} onJoin={vi.fn()} onLeave={vi.fn()} />,
    );

    expect(screen.getByRole('button', { name: 'Add to calendar' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add to calendar' }));
    expect(await screen.findByRole('menuitem', { name: 'Google Calendar' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Download .ics' })).toBeInTheDocument();
  });
});
