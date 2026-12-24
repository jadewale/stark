import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { GameView } from '@stark/shared';
import { and, asc, count, eq, gt, sql } from 'drizzle-orm';
import { db } from '../db';
import { games, teamMembers, teams } from '../db/schema';

const UNIQUE_VIOLATION = '23505';

@Injectable()
export class GamesService {
  async listUpcoming(userId: string): Promise<GameView[]> {
    const [rows, mine] = await Promise.all([
      db
        .select({ game: games, team: teams, memberCount: count(teamMembers.userId) })
        .from(games)
        .leftJoin(teams, eq(teams.gameId, games.id))
        .leftJoin(teamMembers, eq(teamMembers.teamId, teams.id))
        .where(gt(games.startsAt, sql`now()`))
        .groupBy(games.id, teams.id)
        .orderBy(asc(games.startsAt), asc(teams.name)),
      db.select({ gameId: teamMembers.gameId, teamId: teamMembers.teamId }).from(teamMembers).where(eq(teamMembers.userId, userId)),
    ]);
    const myTeam = new Map(mine.map((m) => [m.gameId, m.teamId]));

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
      if (team) view.teams.push({ id: team.id, name: team.name, jerseyColor: team.jerseyColor, memberCount });
    }
    return [...byId.values()];
  }

  /** Locks the team row so two players can't both take the last spot. */
  async join(userId: string, gameId: string, teamId: string): Promise<void> {
    try {
      await db.transaction(async (tx) => {
        const [team] = await tx
          .select({ maxSquadSize: games.maxSquadSize, startsAt: games.startsAt })
          .from(teams)
          .innerJoin(games, eq(games.id, teams.gameId))
          .where(and(eq(teams.id, teamId), eq(teams.gameId, gameId)))
          .for('update', { of: teams });
        if (!team) throw new NotFoundException('Team not found in this game');
        if (team.startsAt <= new Date()) throw new ConflictException('Game has already started');

        const [{ members }] = await tx.select({ members: count() }).from(teamMembers).where(eq(teamMembers.teamId, teamId));
        if (members >= team.maxSquadSize) throw new ConflictException('Team is full');

        await tx.insert(teamMembers).values({ gameId, teamId, userId });
      });
    } catch (err) {
      if (pgCode(err) === UNIQUE_VIOLATION) throw new ConflictException('You are already on a team in this game');
      throw err;
    }
  }

  /** Idempotent: leaving a game you're not in is a no-op. */
  async leave(userId: string, gameId: string): Promise<void> {
    await db.delete(teamMembers).where(and(eq(teamMembers.gameId, gameId), eq(teamMembers.userId, userId)));
  }
}

// Drizzle wraps driver errors in DrizzleQueryError; the pg error is its cause.
function pgCode(err: unknown): string | undefined {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code ?? e?.cause?.code;
}
