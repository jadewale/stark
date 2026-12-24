import { Injectable } from '@nestjs/common';
import type { GameView, TeamMemberView } from '@stark/shared';
import { and, asc, count, eq, gt, sql } from 'drizzle-orm';
import { pgError } from '../admin/db-errors';
import { db } from '../db';
import { games, teamMembers, teams, user } from '../db/schema';

export type JoinOutcome = 'joined' | 'team_not_found' | 'game_started' | 'team_full' | 'already_on_team';

/** What a signed-in player can read and change about games. */
export interface PlayerGamesRepository {
  /** Games that haven't started, soonest first, with each team's members and the user's team. */
  listUpcoming(userId: string): Promise<GameView[]>;
  /**
   * Adds the user to the team unless it's full, started, or they're already on another team in this game.
   * Idempotent: joining the team you're already on returns 'joined', so a retried job reports the truth.
   */
  join(userId: string, gameId: string, teamId: string): Promise<JoinOutcome>;
  /** Removes the user from whichever team they're on in this game. No-op if none. */
  leave(userId: string, gameId: string): Promise<void>;
}

export const PLAYER_GAMES_REPOSITORY = Symbol('PlayerGamesRepository');

const ONE_TEAM_PER_GAME = 'team_members_game_user';

@Injectable()
export class DrizzlePlayerGamesRepository implements PlayerGamesRepository {
  async listUpcoming(userId: string): Promise<GameView[]> {
    const upcoming = gt(games.startsAt, sql`now()`);
    const [rows, mine, members] = await Promise.all([
      db
        .select({ game: games, team: teams, memberCount: count(teamMembers.userId) })
        .from(games)
        .leftJoin(teams, eq(teams.gameId, games.id))
        .leftJoin(teamMembers, eq(teamMembers.teamId, teams.id))
        .where(upcoming)
        .groupBy(games.id, teams.id)
        .orderBy(asc(games.startsAt), asc(teams.name)),
      db.select({ gameId: teamMembers.gameId, teamId: teamMembers.teamId }).from(teamMembers).where(eq(teamMembers.userId, userId)),
      db
        .select({ teamId: teamMembers.teamId, id: user.id, name: user.name, image: user.image })
        .from(teamMembers)
        .innerJoin(user, eq(user.id, teamMembers.userId))
        .innerJoin(games, eq(games.id, teamMembers.gameId))
        .where(upcoming)
        .orderBy(asc(teamMembers.createdAt), asc(teamMembers.id)),
    ]);
    const myTeam = new Map(mine.map((m) => [m.gameId, m.teamId]));
    const membersByTeam = new Map<string, TeamMemberView[]>();
    for (const { teamId, ...member } of members) membersByTeam.set(teamId, [...(membersByTeam.get(teamId) ?? []), member]);

    const byId = new Map<string, GameView>();
    for (const { game, team, memberCount } of rows) {
      let view = byId.get(game.id);
      if (!view) {
        view = {
          id: game.id,
          name: game.name,
          format: game.format,
          maxSquadSize: game.maxSquadSize,
          startsAt: game.startsAt.toISOString(),
          endsAt: game.endsAt.toISOString(),
          teams: [],
          myTeamId: myTeam.get(game.id) ?? null,
        };
        byId.set(game.id, view);
      }
      if (team) {
        view.teams.push({ id: team.id, name: team.name, jerseyColor: team.jerseyColor, memberCount, members: membersByTeam.get(team.id) ?? [] });
      }
    }
    return [...byId.values()];
  }

  /** Locks the team row so two players can't both take the last spot. */
  async join(userId: string, gameId: string, teamId: string): Promise<JoinOutcome> {
    try {
      return await db.transaction(async (tx) => {
        const [team] = await tx
          .select({ maxSquadSize: games.maxSquadSize, startsAt: games.startsAt })
          .from(teams)
          .innerJoin(games, eq(games.id, teams.gameId))
          .where(and(eq(teams.id, teamId), eq(teams.gameId, gameId)))
          .for('update', { of: teams });
        if (!team) return 'team_not_found';
        if (team.startsAt <= new Date()) return 'game_started';

        const [current] = await tx
          .select({ teamId: teamMembers.teamId })
          .from(teamMembers)
          .where(and(eq(teamMembers.gameId, gameId), eq(teamMembers.userId, userId)));
        if (current) return current.teamId === teamId ? 'joined' : 'already_on_team';

        const [{ members }] = await tx.select({ members: count() }).from(teamMembers).where(eq(teamMembers.teamId, teamId));
        if (members >= team.maxSquadSize) return 'team_full';

        await tx.insert(teamMembers).values({ gameId, teamId, userId });
        return 'joined';
      });
    } catch (err) {
      // The same user's requests raced past the membership check; the unique constraint caught the second.
      const pg = pgError(err);
      if (pg?.code === '23505' && pg.constraint === ONE_TEAM_PER_GAME) return 'already_on_team';
      throw err;
    }
  }

  async leave(userId: string, gameId: string): Promise<void> {
    await db.delete(teamMembers).where(and(eq(teamMembers.gameId, gameId), eq(teamMembers.userId, userId)));
  }
}

