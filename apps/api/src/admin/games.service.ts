import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { GAME_FORMATS } from '@stark/shared';
import { and, asc, count, eq, inArray, ne, sql } from 'drizzle-orm';
import { db, schema } from '../db';
import type { Game, Team } from '../db/schema';
import { pgError, toHttpError, TWO_HOURS_APART } from './db-errors';
import { CreateGameDto, GameDetailDto, GameDto, GameSummaryDto, TeamSummaryDto, UpdateGameDto } from './games.dto';

const { games, teams, teamMembers, user } = schema;

@Injectable()
export class GamesService {
  async create(dto: CreateGameDto): Promise<GameDetailDto> {
    const startsAt = new Date(dto.startsAt);
    try {
      const id = await db.transaction(async (tx) => {
        const [game] = await tx
          .insert(games)
          .values({ name: dto.name, format: dto.format, maxSquadSize: dto.maxSquadSize, startsAt, endsAt: new Date(dto.endsAt) })
          .returning({ id: games.id });
        await tx.insert(teams).values(dto.teams.map((t) => ({ gameId: game.id, name: t.name, jerseyColor: t.jerseyColor })));
        return game.id;
      });
      return this.get(id);
    } catch (e) {
      throw await this.mapError(e, startsAt);
    }
  }

  /** Upcoming games soonest first, then past games most recent first. */
  async list(): Promise<GameSummaryDto[]> {
    const rows = await db
      .select()
      .from(games)
      .orderBy(
        sql`${games.startsAt} < now()`,
        sql`case when ${games.startsAt} >= now() then ${games.startsAt} end asc`,
        sql`${games.startsAt} desc`,
      );
    if (!rows.length) return [];

    const teamRows = await db
      .select({ team: teams, memberCount: count(teamMembers.userId) })
      .from(teams)
      .leftJoin(teamMembers, eq(teamMembers.teamId, teams.id))
      .where(inArray(teams.gameId, rows.map((g) => g.id)))
      .groupBy(teams.id)
      .orderBy(asc(teams.createdAt), asc(teams.name));

    return rows.map((game) => ({
      ...toGameDto(game),
      teams: teamRows.filter((r) => r.team.gameId === game.id).map((r) => toTeamSummary(r.team, r.memberCount, game)),
    }));
  }

  async get(id: string): Promise<GameDetailDto> {
    const [game] = await db.select().from(games).where(eq(games.id, id));
    if (!game) throw new NotFoundException('Game not found');

    const [teamRows, memberRows] = await Promise.all([
      db.select().from(teams).where(eq(teams.gameId, id)).orderBy(asc(teams.createdAt), asc(teams.name)),
      db
        .select({ teamId: teamMembers.teamId, userId: teamMembers.userId, name: user.name, joinedAt: teamMembers.joinedAt })
        .from(teamMembers)
        .innerJoin(user, eq(user.id, teamMembers.userId))
        .where(eq(teamMembers.gameId, id))
        .orderBy(asc(teamMembers.joinedAt)),
    ]);

    return {
      ...toGameDto(game),
      teams: teamRows.map((team) => {
        const members = memberRows.filter((m) => m.teamId === team.id).map(({ teamId: _, ...m }) => m);
        return { ...toTeamSummary(team, members.length, game), members };
      }),
    };
  }

  async update(id: string, dto: UpdateGameDto): Promise<GameDetailDto> {
    let startsAt: Date | undefined;
    try {
      await db.transaction(async (tx) => {
        // Lock the game so squad sizes can't change under a concurrent join while we check them.
        const [game] = await tx.select().from(games).where(eq(games.id, id)).for('update');
        if (!game) throw new NotFoundException('Game not found');

        startsAt = dto.startsAt ? new Date(dto.startsAt) : game.startsAt;
        const endsAt = dto.endsAt ? new Date(dto.endsAt) : game.endsAt;
        if (endsAt <= startsAt) throw new BadRequestException('endsAt must be after startsAt');

        if (dto.maxSquadSize !== undefined) {
          const { label, playersPerSide } = GAME_FORMATS[game.format];
          if (dto.maxSquadSize < playersPerSide) {
            throw new BadRequestException(`maxSquadSize must be at least ${playersPerSide} for ${label}`);
          }
          const [biggest] = await tx
            .select({ name: teams.name, members: count(teamMembers.userId) })
            .from(teams)
            .innerJoin(teamMembers, eq(teamMembers.teamId, teams.id))
            .where(eq(teams.gameId, id))
            .groupBy(teams.id)
            .orderBy(sql`count(${teamMembers.userId}) desc`)
            .limit(1);
          if (biggest && biggest.members > dto.maxSquadSize) {
            throw new ConflictException(
              `maxSquadSize can't go below ${biggest.members}: ${biggest.name} already has ${biggest.members} players`,
            );
          }
        }

        await tx
          .update(games)
          .set({ name: dto.name, startsAt: dto.startsAt ? startsAt : undefined, endsAt: dto.endsAt ? endsAt : undefined, maxSquadSize: dto.maxSquadSize })
          .where(eq(games.id, id));
      });
    } catch (e) {
      throw await this.mapError(e, startsAt, id);
    }
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    // Teams and team members go with it (ON DELETE CASCADE).
    const deleted = await db.delete(games).where(eq(games.id, id)).returning({ id: games.id });
    if (!deleted.length) throw new NotFoundException('Game not found');
  }

  /** Turns constraint violations into HTTP errors. For a slot clash, names the game in the way. */
  private async mapError(e: unknown, startsAt: Date | undefined, selfId?: string): Promise<unknown> {
    const http = toHttpError(e);
    if (!http) return e;
    if (pgError(e)?.constraint !== TWO_HOURS_APART || !startsAt) return http;

    const [clash] = await db
      .select({ id: games.id, name: games.name, startsAt: games.startsAt })
      .from(games)
      .where(
        and(
          sql`game_block(${games.startsAt}) && game_block(${startsAt.toISOString()}::timestamptz)`,
          selfId ? ne(games.id, selfId) : undefined,
        ),
      )
      .limit(1);
    return new ConflictException({ statusCode: 409, error: 'Conflict', message: http.message, conflictingGame: clash ?? null });
  }
}

function toGameDto(game: Game): GameDto {
  return { ...game, playersPerSide: GAME_FORMATS[game.format].playersPerSide };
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
