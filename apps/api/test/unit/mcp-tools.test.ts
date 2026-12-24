import { EVENTS } from '@stark/shared';
import { describe, expect, it, vi } from 'vitest';
import { GamesService as AdminGamesService } from '../../src/admin/games.service';
import { GamesService as PlayerGamesService } from '../../src/games/games.service';
import { McpTools } from '../../src/mcp/mcp-tools';
import { PlayersService } from '../../src/players/players.service';
import { sendEvent } from '../../src/inngest/client';
import { FakeGamesRepository } from '../helpers/fake-games-repository';
import { FakePlayerGamesRepository } from '../helpers/fake-player-games-repository';
import { FakeImageStorage } from '../helpers/fake-image-storage';
import { FakePlayersRepository } from '../helpers/fake-players-repository';

vi.mock('../../src/inngest/client', () => ({ sendEvent: vi.fn() }));

function setup() {
  const playerGames = new FakePlayerGamesRepository();
  const players = new FakePlayersRepository();
  const tools = new McpTools(new AdminGamesService(new FakeGamesRepository()), new PlayerGamesService(playerGames), new PlayersService(players, new FakeImageStorage()));
  const run = (role: 'admin' | 'player', name: string, args: unknown = {}) => {
    const principal = role === 'admin' ? ({ role } as const) : ({ role, userId: 'u1' } as const);
    return tools.for(principal).find((t) => t.name === name)!.run(args);
  };
  return { tools, playerGames, players, run };
}

describe('McpTools', () => {
  it('gives admins only admin tools and players only player tools', () => {
    const { tools } = setup();
    expect(tools.for({ role: 'admin' }).map((t) => t.name)).toEqual(['list_games', 'get_game', 'create_game', 'delete_game', 'list_players']);
    expect(tools.for({ role: 'player', userId: 'u1' }).map((t) => t.name)).toEqual([
      'list_upcoming_games',
      'join_team',
      'leave_team',
      'my_games',
      'my_profile',
    ]);
  });

  it('acts as the calling player, queueing joins', async () => {
    const { run, playerGames } = setup();
    const queued = await run('player', 'join_team', { gameId: 'g1', teamId: 't1' });
    expect(queued).toEqual({ status: 'queued', requestId: expect.any(String), gameId: 'g1', teamId: 't1' });
    expect(sendEvent).toHaveBeenCalledWith(EVENTS.gameJoinRequested, {
      requestId: (queued as { requestId: string }).requestId,
      userId: 'u1',
      gameId: 'g1',
      teamId: 't1',
    });
    await run('player', 'leave_team', { gameId: 'g1' });
    expect(playerGames.calls).toEqual([{ method: 'leave', args: ['u1', 'g1'] }]);
  });

  it("my_games keeps only games the player is on, with their team", async () => {
    const { run, playerGames } = setup();
    const team = { id: 't1', name: 'Reds', jerseyColor: 'red', memberCount: 1, members: [] };
    const game = { id: 'g1', name: 'A', format: 'five_a_side', maxSquadSize: 7, startsAt: '', endsAt: '', teams: [team] } as const;
    playerGames.games = [
      { ...game, teams: [team], myTeamId: 't1' },
      { ...game, id: 'g2', teams: [team], myTeamId: null },
    ];
    await expect(run('player', 'my_games')).resolves.toEqual([{ ...game, teams: [team], myTeamId: 't1', myTeam: team }]);
  });

  it('my_profile reads the calling player', async () => {
    const { tools, players } = setup();
    players.addPlayer('Other');
    const me = players.addPlayer('Ada');
    const profile = await tools.for({ role: 'player', userId: me.id }).find((t) => t.name === 'my_profile')!.run({});
    expect(profile).toMatchObject({ id: me.id, name: 'Ada', email: `${me.id}@example.test` });
  });
});
