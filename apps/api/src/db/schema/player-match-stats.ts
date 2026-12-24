import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, integer, pgTable, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { baseColumns } from './columns';
import { games } from './games';
import { teamMembers } from './team-members';

/**
 * One player's stats in one game. The (game_id, user_id) foreign key to team_members means only a
 * member of the game can have stats, and leaving the game removes them.
 */
export const playerMatchStats = pgTable(
  'player_match_stats',
  {
    ...baseColumns,
    gameId: uuid('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    goals: integer('goals').notNull().default(0),
    assists: integer('assists').notNull().default(0),
    cleanSheet: boolean('clean_sheet').notNull().default(false),
    /** Man of the match. */
    motm: boolean('motm').notNull().default(false),
  },
  (t) => [
    unique('player_match_stats_game_user').on(t.gameId, t.userId),
    foreignKey({
      name: 'player_match_stats_member',
      columns: [t.gameId, t.userId],
      foreignColumns: [teamMembers.gameId, teamMembers.userId],
    }).onDelete('cascade'),
    uniqueIndex('player_match_stats_one_motm').on(t.gameId).where(sql`${t.motm}`),
    check('player_match_stats_goals_range', sql`${t.goals} between 0 and 99`),
    check('player_match_stats_assists_range', sql`${t.assists} between 0 and 99`),
  ],
);

export type PlayerMatchStats = typeof playerMatchStats.$inferSelect;
