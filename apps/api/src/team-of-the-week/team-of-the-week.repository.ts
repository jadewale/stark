import { Injectable } from '@nestjs/common';
import type { Formation, GameFormat, Position, TeamOfTheWeek } from '@stark/shared';
import { and, asc, desc, eq, gte, inArray, lt, lte, sql } from 'drizzle-orm';
import { db, schema } from '../db';

const { games, teamMembers, user, gameResults, teamScores, playerMatchStats, teamOfTheWeek, teamOfTheWeekPlayers } = schema;

export const TEAM_OF_THE_WEEK_REPOSITORY = Symbol('TeamOfTheWeekRepository');

/** A finished game in the week. `scores` is empty when no result was posted. */
export type WeekGame = { id: string; format: GameFormat; scores: { teamId: string; goals: number }[] };
/** One player in one game, with their stats (0 / false when none were recorded). */
export type Appearance = {
  gameId: string;
  userId: string;
  name: string;
  teamId: string;
  goals: number;
  assists: number;
  cleanSheet: boolean;
  motm: boolean;
};
export type WeekData = { games: WeekGame[]; appearances: Appearance[] };

export type NewTeamOfTheWeek = {
  weekStart: string;
  format: GameFormat;
  formation: Formation;
  summary: string;
  model: string;
  players: {
    userId: string;
    position: Position;
    reason: string;
    overall: number | null;
    games: number;
    wins: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    motm: number;
  }[];
};

export interface TeamOfTheWeekRepository {
  /** Games that started in [start, end) and have ended by now, with every player on them. */
  weekData(start: Date, end: Date): Promise<WeekData>;
  /** Stores the week's team, replacing one already stored for that week (so a retried step converges). */
  save(team: NewTeamOfTheWeek): Promise<void>;
  /** Players come in the stored order: GK, DEF, MID, FWD. */
  find(weekStart: string): Promise<TeamOfTheWeek | undefined>;
  /** The most recent week's team. */
  latest(): Promise<TeamOfTheWeek | undefined>;
}

@Injectable()
export class DrizzleTeamOfTheWeekRepository implements TeamOfTheWeekRepository {
  async weekData(start: Date, end: Date): Promise<WeekData> {
    const gameRows = await db
      .select({ id: games.id, format: games.format })
      .from(games)
      .where(and(gte(games.startsAt, start), lt(games.startsAt, end), lte(games.endsAt, sql`now()`)))
      .orderBy(asc(games.startsAt));
    if (!gameRows.length) return { games: [], appearances: [] };
    const ids = gameRows.map((g) => g.id);

    const [scoreRows, appearances] = await Promise.all([
      db
        .select({ gameId: gameResults.gameId, teamId: teamScores.teamId, goals: teamScores.goals })
        .from(teamScores)
        .innerJoin(gameResults, eq(gameResults.id, teamScores.resultId))
        .where(inArray(gameResults.gameId, ids)),
      db
        .select({
          gameId: teamMembers.gameId,
          userId: teamMembers.userId,
          name: user.name,
          teamId: teamMembers.teamId,
          goals: sql<number>`coalesce(${playerMatchStats.goals}, 0)`,
          assists: sql<number>`coalesce(${playerMatchStats.assists}, 0)`,
          cleanSheet: sql<boolean>`coalesce(${playerMatchStats.cleanSheet}, false)`,
          motm: sql<boolean>`coalesce(${playerMatchStats.motm}, false)`,
        })
        .from(teamMembers)
        .innerJoin(user, eq(user.id, teamMembers.userId))
        .leftJoin(
          playerMatchStats,
          and(eq(playerMatchStats.gameId, teamMembers.gameId), eq(playerMatchStats.userId, teamMembers.userId)),
        )
        .where(inArray(teamMembers.gameId, ids)),
    ]);

    return {
      games: gameRows.map((g) => ({
        ...g,
        scores: scoreRows.filter((s) => s.gameId === g.id).map(({ teamId, goals }) => ({ teamId, goals })),
      })),
      appearances,
    };
  }

  save(team: NewTeamOfTheWeek) {
    const { players, ...week } = team;
    return db.transaction(async (tx) => {
      await tx.delete(teamOfTheWeek).where(eq(teamOfTheWeek.weekStart, week.weekStart));
      const [{ id }] = await tx.insert(teamOfTheWeek).values(week).returning({ id: teamOfTheWeek.id });
      await tx.insert(teamOfTheWeekPlayers).values(players.map((p) => ({ ...p, teamOfTheWeekId: id })));
    });
  }

  find(weekStart: string) {
    return this.load(eq(teamOfTheWeek.weekStart, weekStart));
  }

  latest() {
    return this.load(undefined);
  }

  private async load(where: ReturnType<typeof eq> | undefined): Promise<TeamOfTheWeek | undefined> {
    const [week] = await db.select().from(teamOfTheWeek).where(where).orderBy(desc(teamOfTheWeek.weekStart)).limit(1);
    if (!week) return undefined;
    const players = await db
      .select({
        userId: teamOfTheWeekPlayers.userId,
        name: user.name,
        image: user.image,
        position: teamOfTheWeekPlayers.position,
        reason: teamOfTheWeekPlayers.reason,
        overall: teamOfTheWeekPlayers.overall,
        games: teamOfTheWeekPlayers.games,
        wins: teamOfTheWeekPlayers.wins,
        goals: teamOfTheWeekPlayers.goals,
        assists: teamOfTheWeekPlayers.assists,
        cleanSheets: teamOfTheWeekPlayers.cleanSheets,
        motm: teamOfTheWeekPlayers.motm,
      })
      .from(teamOfTheWeekPlayers)
      .innerJoin(user, eq(user.id, teamOfTheWeekPlayers.userId))
      .where(eq(teamOfTheWeekPlayers.teamOfTheWeekId, week.id))
      // Players are inserted GK, DEF, MID, FWD; the enum sorts the same way.
      .orderBy(asc(teamOfTheWeekPlayers.position), asc(teamOfTheWeekPlayers.createdAt), asc(user.name));
    return {
      weekStart: week.weekStart,
      format: week.format,
      formation: week.formation as Formation,
      summary: week.summary,
      model: week.model,
      createdAt: week.createdAt.toISOString(),
      players,
    };
  }
}
