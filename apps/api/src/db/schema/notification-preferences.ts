import { boolean, pgTable, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { baseColumns } from './columns';

/** A user's email choices, kept apart from Better Auth's tables. No row means every default (all on). */
export const notificationPreferences = pgTable('notification_preferences', {
  ...baseColumns,
  userId: uuid('user_id').notNull().unique().references(() => user.id, { onDelete: 'cascade' }),
  newGamesEmail: boolean('new_games_email').notNull().default(true),
});

export type NotificationPreferences = typeof notificationPreferences.$inferSelect;
