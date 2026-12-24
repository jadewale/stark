// The AI Team of the Week and its players: one tightly related pair, so one file.
import { date, integer, pgEnum, pgTable, real, text, unique, uuid } from 'drizzle-orm/pg-core';
import { POSITIONS } from '@stark/shared';
import { user } from './auth';
import { baseColumns } from './columns';
import { gameFormat } from './games';

export const playerPosition = pgEnum('player_position', POSITIONS);

/** One team per week. week_start is the Monday (UTC) the week begins; created_at is when it was picked. */
export const teamOfTheWeek = pgTable('team_of_the_week', {
  ...baseColumns,
  weekStart: date('week_start', { mode: 'string' }).notNull().unique('team_of_the_week_week'),
  format: gameFormat('format').notNull(),
  /** GK-DEF-MID-FWD, one of @stark/shared FORMATIONS for the format. */
  formation: text('formation').notNull(),
  summary: text('summary').notNull(),
  /** The OpenAI model that picked it. */
  model: text('model').notNull(),
});

/** A player in a Team of the Week, with their rating and week stats as they were when picked. */
export const teamOfTheWeekPlayers = pgTable(
  'team_of_the_week_players',
  {
    ...baseColumns,
    teamOfTheWeekId: uuid('team_of_the_week_id').notNull().references(() => teamOfTheWeek.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    position: playerPosition('position').notNull(),
    reason: text('reason').notNull(),
    overall: real('overall'),
    games: integer('games').notNull(),
    wins: integer('wins').notNull(),
    goals: integer('goals').notNull(),
    assists: integer('assists').notNull(),
    cleanSheets: integer('clean_sheets').notNull(),
    motm: integer('motm').notNull(),
  },
  (t) => [unique('team_of_the_week_players_user').on(t.teamOfTheWeekId, t.userId)],
);

export type TeamOfTheWeekRow = typeof teamOfTheWeek.$inferSelect;
export type TeamOfTheWeekPlayerRow = typeof teamOfTheWeekPlayers.$inferSelect;
