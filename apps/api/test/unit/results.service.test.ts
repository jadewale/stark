import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { EVENTS } from '@stark/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sendEvent } from '../../src/inngest/client';
import { PlayerStatsDto, PostResultDto } from '../../src/results/results.dto';
import { ResultsService } from '../../src/results/results.service';
import { pgViolation } from '../helpers/fake-games-repository';
import { FakeResultsRepository } from '../helpers/fake-results-repository';

vi.mock('../../src/inngest/client', () => ({ sendEvent: vi.fn(async () => ({ ids: ['evt'] })) }));

const HOUR = 3600_000;
const stats = (s: Partial<PlayerStatsDto> = {}): PlayerStatsDto => ({ goals: 0, assists: 0, cleanSheet: false, motm: false, ...s });

describe('ResultsService', () => {
  let repo: FakeResultsRepository;
  let service: ResultsService;

  function addGame(id: string, endsAt: Date) {
    repo.games.set(id, {
      id,
      name: 'Thursday 5s',
      format: 'five_a_side',
      startsAt: new Date(endsAt.getTime() - HOUR),
      endsAt,
      teams: [
        { id: `${id}-reds`, name: 'Reds', jerseyColor: 'red' },
        { id: `${id}-blues`, name: 'Blues', jerseyColor: 'blue' },
      ],
    });
    repo.members.set(id, new Map([['ada', { teamId: `${id}-reds`, name: 'Ada' }], ['bo', { teamId: `${id}-blues`, name: 'Bo' }]]));
  }

  beforeEach(() => {
    vi.mocked(sendEvent).mockClear();
    repo = new FakeResultsRepository();
    service = new ResultsService(repo);
    addGame('past', new Date(Date.now() - HOUR));
    addGame('future', new Date(Date.now() + HOUR));
  });

  describe('postResult', () => {
    it("409s before the game's endsAt and stores nothing", async () => {
      const err = await service.postResult('future', { redGoals: 1, blueGoals: 0 }).catch((e) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.message).toBe("Game hasn't ended");
      expect(repo.results.size).toBe(0);
      expect(sendEvent).not.toHaveBeenCalled();
    });

    it('404s for an unknown game', async () => {
      await expect(service.postResult('nope', { redGoals: 1 })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('stores goals by jersey colour and returns scores, highest first, with outcomes', async () => {
      const result = await service.postResult('past', { redGoals: 1, blueGoals: 3, notes: 'Late winner', postedBy: 'Ada' });
      expect(result.scores).toEqual([
        { teamId: 'past-blues', name: 'Blues', jerseyColor: 'blue', goals: 3, outcome: 'win' },
        { teamId: 'past-reds', name: 'Reds', jerseyColor: 'red', goals: 1, outcome: 'loss' },
      ]);
      expect(result).toMatchObject({ gameId: 'past', notes: 'Late winner', postedBy: 'Ada', playerStats: [] });
    });

    it('sends game/result-posted after saving', async () => {
      const result = await service.postResult('past', { redGoals: 2, blueGoals: 2 });
      expect(result.scores.map((s) => s.outcome)).toEqual(['draw', 'draw']);
      expect(sendEvent).toHaveBeenCalledWith(
        EVENTS.gameResultPosted,
        { gameId: 'past', postedAt: result.postedAt },
        { id: `game-result-posted-past-${result.postedAt}` },
      );
    });

    it('still returns the saved result when the event fails to send', async () => {
      vi.mocked(sendEvent).mockRejectedValueOnce(new Error('inngest down'));
      vi.spyOn(console, 'error').mockImplementationOnce(() => {});
      await expect(service.postResult('past', { redGoals: 1, blueGoals: 0 })).resolves.toMatchObject({ gameId: 'past' });
    });

    it.each<[string, PostResultDto, string]>([
      ['a team without goals', { redGoals: 1 }, 'Give goals for Blues (blueGoals)'],
      ['goals for a colour not in the game', { redGoals: 1, blueGoals: 0, greenGoals: 2 }, 'No team in this game wears green'],
    ])('400s for %s', async (_, dto, message) => {
      const err = await service.postResult('past', dto).catch((e) => e);
      expect(err).toBeInstanceOf(BadRequestException);
      expect(err.message).toBe(message);
      expect(repo.results.size).toBe(0);
    });
  });

  describe('saveStats', () => {
    it("409s before the game's endsAt", async () => {
      await expect(service.saveStats('future', 'ada', stats({ goals: 1 }))).rejects.toThrow("Game hasn't ended");
    });

    it("404s for a player who isn't in the game", async () => {
      await expect(service.saveStats('past', 'stranger', stats())).rejects.toThrow("That player isn't on a team in this game");
    });

    it('returns the saved line with the player name and team', async () => {
      await expect(service.saveStats('past', 'ada', stats({ goals: 2, motm: true }))).resolves.toEqual({
        userId: 'ada',
        name: 'Ada',
        teamId: 'past-reds',
        goals: 2,
        assists: 0,
        cleanSheet: false,
        motm: true,
      });
    });

    it('409s when the one-MOTM index rejects a concurrent pick', async () => {
      repo.failWith = pgViolation('23505', 'player_match_stats_one_motm');
      await expect(service.saveStats('past', 'ada', stats({ motm: true }))).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('getResult', () => {
    it('404s until a result is posted, then includes player stats', async () => {
      await expect(service.getResult('past')).rejects.toThrow('No result has been posted for this game');
      await service.saveStats('past', 'bo', stats({ goals: 1, cleanSheet: true }));
      await service.postResult('past', { redGoals: 0, blueGoals: 1 });
      const result = await service.getResult('past');
      expect(result.playerStats).toEqual([expect.objectContaining({ userId: 'bo', goals: 1, cleanSheet: true })]);
    });
  });
});
