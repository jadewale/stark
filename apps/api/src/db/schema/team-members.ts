import { pgTable, unique, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { baseColumns } from './columns';
import { games } from './games';
import { teams } from './teams';

/** A user on a team. created_at is when they joined. Unique (game, user): one team per user per game. */
export const teamMembers = pgTable(
  'team_members',
  {
    ...baseColumns,
    gameId: uuid('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
  },
  (t) => [unique('team_members_game_user').on(t.gameId, t.userId)],
);

export type TeamMember = typeof teamMembers.$inferSelect;
