import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, ne } from 'drizzle-orm';
import type { GameFormat } from '@stark/shared';
import { db, schema } from '../db';

const { games, teams, teamMembers, gameResults, teamScores, playerMatchStats, user } = schema;

export const RESULTS_REPOSITORY = Symbol('ResultsRepository');

/** What posting a result needs to know about the game. */
export type GameForResult = {
  id: string;
  name: string;
  format: GameFormat;
  startsAt: Date;
  endsAt: Date;
  teams: { id: string; name: string; jerseyColor: string }[];
};

export type NewResult = { postedBy: string | null; notes: string | null; scores: { teamId: string; goals: number }[] };
export type StatsInput = { goals: number; assists: number; cleanSheet: boolean; motm: boolean };

export type StoredResult = {
  postedBy: string | null;
  notes: string | null;
  postedAt: Date;
  scores: { teamId: string; name: string; jerseyColor: string; goals: number }[];
};
export type StoredPlayerStats = StatsInput & { userId: string; name: string; teamId: string };

/** Results, team scores and player stats. The service checks the game has ended before writing. */
export interface ResultsRepository {
  findGame(gameId: string): Promise<GameForResult | undefined>;
  /** Creates or replaces the game's result and all its team scores, in one transaction. */
  saveResult(gameId: string, result: NewResult): Promise<void>;
  getResult(gameId: string): Promise<StoredResult | undefined>;
  /**
   * Creates or replaces one player's stats. Setting motm takes it from whoever had it.
   * Returns 'not_member' if the user isn't on a team in this game.
   */
  saveStats(gameId: string, userId: string, stats: StatsInput): Promise<'saved' | 'not_member'>;
  /** Every player with stats in the game, most goals first. */
  listStats(gameId: string): Promise<StoredPlayerStats[]>;
}

@Injectable()
export class DrizzleResultsRepository implements ResultsRepository {
  async findGame(gameId: string) {
    const [game] = await db
      .select({ id: games.id, name: games.name, format: games.format, startsAt: games.startsAt, endsAt: games.endsAt })
      .from(games)
      .where(eq(games.id, gameId));
    if (!game) return undefined;
    const teamRows = await db
      .select({ id: teams.id, name: teams.name, jerseyColor: teams.jerseyColor })
      .from(teams)
      .where(eq(teams.gameId, gameId))
      .orderBy(asc(teams.createdAt), asc(teams.name));
    return { ...game, teams: teamRows };
  }

  saveResult(gameId: string, result: NewResult) {
    return db.transaction(async (tx) => {
      const [{ id }] = await tx
        .insert(gameResults)
        .values({ gameId, postedBy: result.postedBy, notes: result.notes })
        .onConflictDoUpdate({
          target: gameResults.gameId,
          set: { postedBy: result.postedBy, notes: result.notes, updatedAt: new Date() },
        })
        .returning({ id: gameResults.id });
      await tx.delete(teamScores).where(eq(teamScores.resultId, id));
      if (result.scores.length) await tx.insert(teamScores).values(result.scores.map((s) => ({ ...s, resultId: id })));
    });
  }

  async getResult(gameId: string) {
    const [result] = await db.select().from(gameResults).where(eq(gameResults.gameId, gameId));
    if (!result) return undefined;
    const scores = await db
      .select({ teamId: teams.id, name: teams.name, jerseyColor: teams.jerseyColor, goals: teamScores.goals })
      .from(teamScores)
      .innerJoin(teams, eq(teams.id, teamScores.teamId))
      .where(eq(teamScores.resultId, result.id))
      .orderBy(asc(teams.createdAt), asc(teams.name));
    return { postedBy: result.postedBy, notes: result.notes, postedAt: result.updatedAt, scores };
  }

  async saveStats(gameId: string, userId: string, stats: StatsInput) {
    return db.transaction(async (tx) => {
      const [member] = await tx
        .select({ id: teamMembers.id })
        .from(teamMembers)
        .where(and(eq(teamMembers.gameId, gameId), eq(teamMembers.userId, userId)));
      if (!member) return 'not_member' as const;

      if (stats.motm) {
        await tx
          .update(playerMatchStats)
          .set({ motm: false })
          .where(and(eq(playerMatchStats.gameId, gameId), ne(playerMatchStats.userId, userId), eq(playerMatchStats.motm, true)));
      }
      await tx
        .insert(playerMatchStats)
        .values({ gameId, userId, ...stats })
        .onConflictDoUpdate({ target: [playerMatchStats.gameId, playerMatchStats.userId], set: { ...stats, updatedAt: new Date() } });
      return 'saved' as const;
    });
  }

  listStats(gameId: string) {
    return db
      .select({
        userId: playerMatchStats.userId,
        name: user.name,
        teamId: teamMembers.teamId,
        goals: playerMatchStats.goals,
        assists: playerMatchStats.assists,
        cleanSheet: playerMatchStats.cleanSheet,
        motm: playerMatchStats.motm,
      })
      .from(playerMatchStats)
      .innerJoin(user, eq(user.id, playerMatchStats.userId))
      .innerJoin(teamMembers, and(eq(teamMembers.gameId, playerMatchStats.gameId), eq(teamMembers.userId, playerMatchStats.userId)))
      .where(eq(playerMatchStats.gameId, gameId))
      .orderBy(desc(playerMatchStats.goals), desc(playerMatchStats.assists), asc(user.name));
  }
}
