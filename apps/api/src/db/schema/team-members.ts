import { pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { games } from './games';
import { teams } from './teams';

/** A user on a team. The (game, user) key means one team per user per game. */
export const teamMembers = pgTable(
  'team_members',
  {
    gameId: uuid('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.userId] })],
);

export type TeamMember = typeof teamMembers.$inferSelect;
