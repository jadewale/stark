import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CreateGameDto } from '../../src/admin/games.dto';
import { GamesService } from '../../src/admin/games.service';
import { FakeGamesRepository, pgViolation } from '../helpers/fake-games-repository';

const dto: CreateGameDto = {
  name: 'Thursday 5s',
  format: 'five_a_side',
  startsAt: '2030-01-10T19:00:00.000Z',
  endsAt: '2030-01-10T20:00:00.000Z',
  maxSquadSize: 7,
  teams: [
    { name: 'Reds', jerseyColor: 'red' },
    { name: 'Blues', jerseyColor: 'blue' },
  ],
};

describe('GamesService', () => {
  let repo: FakeGamesRepository;
  let service: GamesService;
  beforeEach(() => {
    repo = new FakeGamesRepository();
    service = new GamesService(repo);
  });

  it('creates a game and returns it with players per side and spots left', async () => {
    const game = await service.create(dto);
    expect(game).toMatchObject({ name: 'Thursday 5s', playersPerSide: 5, maxSquadSize: 7 });
    expect(game.teams.map((t) => [t.name, t.memberCount, t.spotsLeft])).toEqual([
      ['Reds', 0, 7],
      ['Blues', 0, 7],
    ]);
  });

  describe('maps database errors to HTTP', () => {
    it('23P01 games_two_hours_apart → 409 naming the clashing game', async () => {
      const clash = { id: 'g0', name: 'Earlier game', startsAt: new Date('2030-01-10T18:00:00Z') };
      repo.clash = clash;
      repo.failWith = pgViolation('23P01', 'games_two_hours_apart');

      const err = await service.create(dto).catch((e) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.getResponse()).toMatchObject({ statusCode: 409, conflictingGame: clash });
      expect(repo.clashLookups).toEqual([{ startsAt: new Date(dto.startsAt), excludeId: undefined }]);
    });

    it('23505 unique violation → 409 with the constraint message', async () => {
      repo.failWith = pgViolation('23505', 'teams_game_jersey');
      await expect(service.create(dto)).rejects.toThrow(new ConflictException('Jersey colours must be unique within a game'));
    });

    it('23514 check violation → 400', async () => {
      repo.failWith = pgViolation('23514', 'games_squad_fits_format');
      await expect(service.create(dto)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rethrows anything else unchanged', async () => {
      const boom = new Error('connection lost');
      repo.failWith = boom;
      await expect(service.create(dto)).rejects.toBe(boom);
    });

    it('on update, looks up the clash excluding the game itself', async () => {
      const { id } = await service.create(dto);
      repo.failWith = pgViolation('23P01', 'games_two_hours_apart');
      await expect(service.update(id, { startsAt: '2030-01-10T21:00:00.000Z', endsAt: '2030-01-10T22:00:00.000Z' })).rejects.toBeInstanceOf(ConflictException);
      expect(repo.clashLookups.at(-1)).toEqual({ startsAt: new Date('2030-01-10T21:00:00.000Z'), excludeId: id });
    });
  });

  describe('update', () => {
    it('rejects endsAt before the stored startsAt with 400', async () => {
      const { id } = await service.create(dto);
      await expect(service.update(id, { endsAt: '2030-01-10T18:00:00.000Z' })).rejects.toBeInstanceOf(BadRequestException);
    });

    it("rejects a squad below the format's players per side with 400", async () => {
      const { id } = await service.create(dto);
      await expect(service.update(id, { maxSquadSize: 4 })).rejects.toThrow('at least 5 for 5-a-side');
    });

    it("rejects a squad below a team's current members with 409", async () => {
      const { id } = await service.create(dto);
      const member = { id: 'm', userId: 'u', name: 'P', joinedAt: new Date() };
      repo.games.get(id)!.teams[0].members = Array.from({ length: 6 }, () => member);
      await expect(service.update(id, { maxSquadSize: 5 })).rejects.toThrow(ConflictException);
    });

    it('404s for an unknown game', async () => {
      await expect(service.update('missing', { name: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  it('get and remove 404 for an unknown game', async () => {
    await expect(service.get('missing')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove('missing')).rejects.toBeInstanceOf(NotFoundException);
  });
});
