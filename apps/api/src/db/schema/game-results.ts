import { pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { baseColumns } from './columns';
import { games } from './games';

/** A game's result, one per game. Scores live in team_scores. updated_at is when it was last posted. */
export const gameResults = pgTable('game_results', {
  ...baseColumns,
  gameId: uuid('game_id').notNull().unique('game_results_game').references(() => games.id, { onDelete: 'cascade' }),
  /** Free text, e.g. the admin's name. Admin calls carry an API key, not a user, so this is not a user id. */
  postedBy: text('posted_by'),
  notes: text('notes'),
});

export type GameResult = typeof gameResults.$inferSelect;
