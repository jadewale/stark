import { EVENTS } from '@stark/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GamesService } from '../../src/games/games.service';
import { sendEvent } from '../../src/inngest/client';
import { FakePlayerGamesRepository } from '../helpers/fake-player-games-repository';

vi.mock('../../src/inngest/client', () => ({ sendEvent: vi.fn() }));

describe('GamesService', () => {
  let repo: FakePlayerGamesRepository;
  let service: GamesService;
  beforeEach(() => {
    vi.mocked(sendEvent).mockReset();
    repo = new FakePlayerGamesRepository();
    service = new GamesService(repo);
  });

  it('lists upcoming games for the signed-in user', async () => {
    repo.games = [{ id: 'g1', name: 'Thursday', format: 'five_a_side', maxSquadSize: 7, startsAt: '', endsAt: '', teams: [], myTeamId: null }];
    await expect(service.listUpcoming('u1')).resolves.toEqual(repo.games);
    expect(repo.calls).toEqual([{ method: 'listUpcoming', args: ['u1'] }]);
  });

  it('queues a join request and returns its id without touching the repository', async () => {
    const accepted = await service.requestJoin('u1', 'g1', 't1');

    expect(accepted).toEqual({ requestId: expect.any(String), status: 'queued' });
    expect(sendEvent).toHaveBeenCalledWith(EVENTS.gameJoinRequested, {
      requestId: accepted.requestId,
      userId: 'u1',
      gameId: 'g1',
      teamId: 't1',
    });
    expect(repo.calls).toEqual([]);
  });

  it('gives every request its own id', async () => {
    const [a, b] = await Promise.all([service.requestJoin('u1', 'g1', 't1'), service.requestJoin('u1', 'g1', 't1')]);
    expect(a.requestId).not.toBe(b.requestId);
  });

  it('leaves through the repository', async () => {
    await service.leave('u1', 'g1');
    expect(repo.calls).toEqual([{ method: 'leave', args: ['u1', 'g1'] }]);
  });
});
