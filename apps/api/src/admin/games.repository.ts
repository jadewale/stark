import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import { db, schema } from '../db';
import type { Game, Team } from '../db/schema';

const { games, teams, teamMembers, user } = schema;

export const GAMES_REPOSITORY = Symbol('GamesRepository');

export type NewGame = Pick<Game, 'name' | 'format' | 'maxSquadSize' | 'startsAt' | 'endsAt'>;
export type NewTeam = Pick<Team, 'name' | 'jerseyColor'>;
export type GameChanges = Partial<Pick<Game, 'name' | 'maxSquadSize' | 'startsAt' | 'endsAt'>>;

export type TeamWithCount = Team & { memberCount: number };
export type GameWithTeamCounts = Game & { teams: TeamWithCount[] };
/** joinedAt is the membership's created_at. */
export type Member = { id: string; userId: string; name: string; joinedAt: Date };
export type GameWithMembers = Game & { teams: (Team & { members: Member[] })[] };
/** The game as locked for an update, with its fullest team so squad-size cuts can be checked. */
export type LockedGame = Game & { fullestTeam?: { name: string; members: number } };

/**
 * Admin-side storage for games and their teams. Constraint violations (e.g. games_two_hours_apart)
 * surface as the driver's error; the service maps them to HTTP.
 */
export interface GamesRepository {
  /** Inserts the game and its teams in one transaction. Returns the game id. */
  createWithTeams(game: NewGame, teams: NewTeam[]): Promise<string>;
  /** Upcoming games soonest first, then past games most recent first. */
  list(): Promise<GameWithTeamCounts[]>;
  get(id: string): Promise<GameWithMembers | undefined>;
  /**
   * Locks the game, asks `decide` for the changes (it may throw to abort), and applies them,
   * all in one transaction. Returns false if the game doesn't exist.
   */
  update(id: string, decide: (game: LockedGame) => GameChanges): Promise<boolean>;
  /** Deletes the game; teams and memberships cascade. Returns false if it didn't exist. */
  delete(id: string): Promise<boolean>;
  /** A game whose 2-hour start block overlaps the one starting at `startsAt`, other than `excludeId`. */
  findStartClash(startsAt: Date, excludeId?: string): Promise<Pick<Game, 'id' | 'name' | 'startsAt'> | undefined>;
}

const teamOrder = [asc(teams.createdAt), asc(teams.name)];

@Injectable()
export class DrizzleGamesRepository implements GamesRepository {
  createWithTeams(game: NewGame, newTeams: NewTeam[]) {
    return db.transaction(async (tx) => {
      const [{ id }] = await tx.insert(games).values(game).returning({ id: games.id });
      await tx.insert(teams).values(newTeams.map((t) => ({ ...t, gameId: id })));
      return id;
    });
  }

  async list() {
    const rows = await db
      .select()
      .from(games)
      .orderBy(
        sql`${games.startsAt} < now()`,
        sql`case when ${games.startsAt} >= now() then ${games.startsAt} end asc`,
        desc(games.startsAt),
      );
    if (!rows.length) return [];

    const teamRows = await db
      .select({ team: teams, memberCount: count(teamMembers.id) })
      .from(teams)
      .leftJoin(teamMembers, eq(teamMembers.teamId, teams.id))
      .where(inArray(teams.gameId, rows.map((g) => g.id)))
      .groupBy(teams.id)
      .orderBy(...teamOrder);

    return rows.map((game) => ({
      ...game,
      teams: teamRows.filter((r) => r.team.gameId === game.id).map((r) => ({ ...r.team, memberCount: r.memberCount })),
    }));
  }

  async get(id: string) {
    const [game] = await db.select().from(games).where(eq(games.id, id));
    if (!game) return undefined;

    const [teamRows, memberRows] = await Promise.all([
      db.select().from(teams).where(eq(teams.gameId, id)).orderBy(...teamOrder),
      db
        .select({
          teamId: teamMembers.teamId,
          id: teamMembers.id,
          userId: teamMembers.userId,
          name: user.name,
          joinedAt: teamMembers.createdAt,
        })
        .from(teamMembers)
        .innerJoin(user, eq(user.id, teamMembers.userId))
        .where(eq(teamMembers.gameId, id))
        .orderBy(asc(teamMembers.createdAt)),
    ]);

    return {
      ...game,
      teams: teamRows.map((team) => ({
        ...team,
        members: memberRows.filter((m) => m.teamId === team.id).map(({ teamId: _, ...m }) => m),
      })),
    };
  }

  update(id: string, decide: (game: LockedGame) => GameChanges) {
    return db.transaction(async (tx) => {
      const [game] = await tx.select().from(games).where(eq(games.id, id)).for('update');
      if (!game) return false;

      const [fullestTeam] = await tx
        .select({ name: teams.name, members: count(teamMembers.id) })
        .from(teams)
        .innerJoin(teamMembers, eq(teamMembers.teamId, teams.id))
        .where(eq(teams.gameId, id))
        .groupBy(teams.id)
        .orderBy(desc(count(teamMembers.id)))
        .limit(1);

      const changes = decide({ ...game, fullestTeam });
      if (Object.values(changes).some((v) => v !== undefined)) {
        await tx.update(games).set(changes).where(eq(games.id, id));
      }
      return true;
    });
  }

  async delete(id: string) {
    const deleted = await db.delete(games).where(eq(games.id, id)).returning({ id: games.id });
    return deleted.length > 0;
  }

  async findStartClash(startsAt: Date, excludeId?: string) {
    const [clash] = await db
      .select({ id: games.id, name: games.name, startsAt: games.startsAt })
      .from(games)
      .where(
        and(
          sql`game_block(${games.startsAt}) && game_block(${startsAt.toISOString()}::timestamptz)`,
          excludeId ? ne(games.id, excludeId) : undefined,
        ),
      )
      .limit(1);
    return clash;
  }
}
