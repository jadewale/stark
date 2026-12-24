import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import type { JoinOutcome } from '../../src/games/player-games.repository';
import { GamesService } from '../../src/games/games.service';
import { FakePlayerGamesRepository } from '../helpers/fake-player-games-repository';

describe('GamesService', () => {
  let repo: FakePlayerGamesRepository;
  let service: GamesService;
  beforeEach(() => {
    repo = new FakePlayerGamesRepository();
    service = new GamesService(repo);
  });

  it('lists upcoming games for the signed-in user', async () => {
    repo.games = [{ id: 'g1', name: 'Thursday', format: 'five_a_side', maxSquadSize: 7, startsAt: '', endsAt: '', teams: [], myTeamId: null }];
    await expect(service.listUpcoming('u1')).resolves.toEqual(repo.games);
    expect(repo.calls).toEqual([{ method: 'listUpcoming', args: ['u1'] }]);
  });

  it('resolves when the repository reports joined', async () => {
    await expect(service.join('u1', 'g1', 't1')).resolves.toBeUndefined();
    expect(repo.calls).toEqual([{ method: 'join', args: ['u1', 'g1', 't1'] }]);
  });

  const failures: [JoinOutcome, new (...args: never[]) => Error, string][] = [
    ['team_not_found', NotFoundException, 'Team not found in this game'],
    ['game_started', ConflictException, 'Game has already started'],
    ['team_full', ConflictException, 'Team is full'],
    ['already_on_team', ConflictException, 'You are already on a team in this game'],
  ];
  it.each(failures)('turns %s into %s "%s"', async (outcome, type, message) => {
    repo.joinOutcome = outcome;
    const error = await service.join('u1', 'g1', 't1').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(type);
    expect((error as Error).message).toBe(message);
  });

  it('leaves through the repository', async () => {
    await service.leave('u1', 'g1');
    expect(repo.calls).toEqual([{ method: 'leave', args: ['u1', 'g1'] }]);
  });
});
