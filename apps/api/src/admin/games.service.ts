import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { GAME_FORMATS } from '@stark/shared';
import type { Game, Team } from '../db/schema';
import { pgError, toHttpError, TWO_HOURS_APART } from './db-errors';
import { CreateGameDto, GameDetailDto, GameDto, GameSummaryDto, TeamSummaryDto, UpdateGameDto } from './games.dto';
import { GAMES_REPOSITORY, type GamesRepository } from './games.repository';

@Injectable()
export class GamesService {
  constructor(@Inject(GAMES_REPOSITORY) private readonly repo: GamesRepository) {}

  async create(dto: CreateGameDto): Promise<GameDetailDto> {
    const startsAt = new Date(dto.startsAt);
    try {
      const id = await this.repo.createWithTeams(
        { name: dto.name, format: dto.format, maxSquadSize: dto.maxSquadSize, startsAt, endsAt: new Date(dto.endsAt) },
        dto.teams,
      );
      return this.get(id);
    } catch (e) {
      throw await this.mapError(e, startsAt);
    }
  }

  async list(): Promise<GameSummaryDto[]> {
    const rows = await this.repo.list();
    return rows.map((game) => ({
      ...toGameDto(game),
      teams: game.teams.map((t) => toTeamSummary(t, t.memberCount, game)),
    }));
  }

  async get(id: string): Promise<GameDetailDto> {
    const game = await this.repo.get(id);
    if (!game) throw new NotFoundException('Game not found');
    return {
      ...toGameDto(game),
      teams: game.teams.map((t) => ({ ...toTeamSummary(t, t.members.length, game), members: t.members })),
    };
  }

  async update(id: string, dto: UpdateGameDto): Promise<GameDetailDto> {
    let startsAt: Date | undefined;
    try {
      const found = await this.repo.update(id, (game) => {
        startsAt = dto.startsAt ? new Date(dto.startsAt) : game.startsAt;
        const endsAt = dto.endsAt ? new Date(dto.endsAt) : game.endsAt;
        if (endsAt <= startsAt) throw new BadRequestException('endsAt must be after startsAt');

        if (dto.maxSquadSize !== undefined) {
          const { label, playersPerSide } = GAME_FORMATS[game.format];
          if (dto.maxSquadSize < playersPerSide) {
            throw new BadRequestException(`maxSquadSize must be at least ${playersPerSide} for ${label}`);
          }
          const fullest = game.fullestTeam;
          if (fullest && fullest.members > dto.maxSquadSize) {
            throw new ConflictException(
              `maxSquadSize can't go below ${fullest.members}: ${fullest.name} already has ${fullest.members} players`,
            );
          }
        }

        return {
          name: dto.name,
          maxSquadSize: dto.maxSquadSize,
          startsAt: dto.startsAt ? startsAt : undefined,
          endsAt: dto.endsAt ? endsAt : undefined,
        };
      });
      if (!found) throw new NotFoundException('Game not found');
    } catch (e) {
      throw await this.mapError(e, startsAt, id);
    }
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    if (!(await this.repo.delete(id))) throw new NotFoundException('Game not found');
  }

  /** Turns constraint violations into HTTP errors. For a slot clash, names the game in the way. */
  private async mapError(e: unknown, startsAt: Date | undefined, selfId?: string): Promise<unknown> {
    const http = toHttpError(e);
    if (!http) return e;
    if (pgError(e)?.constraint !== TWO_HOURS_APART || !startsAt) return http;

    const clash = await this.repo.findStartClash(startsAt, selfId);
    return new ConflictException({ statusCode: 409, error: 'Conflict', message: http.message, conflictingGame: clash ?? null });
  }
}

function toGameDto(game: Game): GameDto {
  const { id, name, format, maxSquadSize, startsAt, endsAt, createdAt, updatedAt } = game;
  return { id, name, format, playersPerSide: GAME_FORMATS[format].playersPerSide, maxSquadSize, startsAt, endsAt, createdAt, updatedAt };
}

function toTeamSummary(team: Team, memberCount: number, game: Game): TeamSummaryDto {
  return {
    id: team.id,
    name: team.name,
    jerseyColor: team.jerseyColor,
    memberCount,
    spotsLeft: Math.max(0, game.maxSquadSize - memberCount),
  };
}
