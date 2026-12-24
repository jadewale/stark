import { pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { timestamps } from './columns';
import { games } from './games';

export const teams = pgTable(
  'teams',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    gameId: uuid('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** One colour per team, e.g. "#d32f2f" or "red". Unique within a game. */
    jerseyColor: text('jersey_color').notNull(),
    ...timestamps,
  },
  (t) => [unique('teams_game_name').on(t.gameId, t.name), unique('teams_game_jersey').on(t.gameId, t.jerseyColor)],
);

export type Team = typeof teams.$inferSelect;
