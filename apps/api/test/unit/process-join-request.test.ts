import { SOCKET_EVENTS } from '@stark/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import type { JoinOutcome } from '../../src/games/player-games.repository';
import { handleJoinRequest, processJoinRequest } from '../../src/games/process-join-request';
import { FakePlayerGamesRepository } from '../helpers/fake-player-games-repository';
import { FakeUserNotifier } from '../helpers/fake-user-notifier';

/** Runs each step inline and records its id, standing in for Inngest's step tools. */
class FakeSteps {
  ran: string[] = [];
  async run<T>(id: string, fn: () => T | Promise<T>) {
    this.ran.push(id);
    return fn();
  }
}

const request = { requestId: 'r1', userId: 'u1', gameId: 'g1', teamId: 't1' };

describe('process-join-request', () => {
  let games: FakePlayerGamesRepository;
  let notifier: FakeUserNotifier;
  let steps: FakeSteps;
  beforeEach(() => {
    games = new FakePlayerGamesRepository();
    notifier = new FakeUserNotifier();
    steps = new FakeSteps();
  });

  it('runs one join per game at a time', () => {
    expect(processJoinRequest.opts.concurrency).toEqual({ limit: 1, key: 'event.data.gameId' });
  });

  it('joins in one step, then tells the player it succeeded', async () => {
    await expect(handleJoinRequest({ games, notifier }, request, steps)).resolves.toEqual({ outcome: 'joined' });

    expect(steps.ran).toEqual(['join-team', 'notify-player']);
    expect(games.calls).toEqual([{ method: 'join', args: ['u1', 'g1', 't1'] }]);
    expect(notifier.sent).toEqual([
      { userId: 'u1', event: SOCKET_EVENTS.joinSucceeded, payload: { requestId: 'r1', gameId: 'g1', teamId: 't1' } },
    ]);
  });

  const failures: [JoinOutcome, string, string][] = [
    ['team_full', 'team_full', 'Game not available'],
    ['team_not_found', 'game_not_available', 'Game not available'],
    ['game_started', 'game_not_available', 'Game not available'],
    ['already_on_team', 'already_joined', 'You are already on a team in this game'],
  ];
  it.each(failures)('tells the player %s failed as %s "%s", without throwing', async (outcome, reason, message) => {
    games.joinOutcome = outcome;
    await expect(handleJoinRequest({ games, notifier }, request, steps)).resolves.toEqual({ outcome });
    expect(notifier.sent).toEqual([
      { userId: 'u1', event: SOCKET_EVENTS.joinFailed, payload: { requestId: 'r1', gameId: 'g1', teamId: 't1', reason, message } },
    ]);
  });

  it('throws without notifying when the join itself errors, so Inngest retries', async () => {
    games.join = async () => {
      throw new Error('connection reset');
    };
    await expect(handleJoinRequest({ games, notifier }, request, steps)).rejects.toThrow('connection reset');
    expect(notifier.sent).toEqual([]);
  });
});
